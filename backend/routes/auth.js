import jwt from 'jsonwebtoken';
import { Router } from 'express';
import { ZodError } from 'zod';
import { compareSync, hashSync } from 'bcrypt';
import { createTransport } from 'nodemailer';
import pool from '../utils/dbConnect.js'; // Assuming this now exports a 'pg' pool
import generateSecureOTP from '../utils/verificationCode.js';
import { fgPassSchema, loginSchema } from '../schemas/Credentials.schema.js';

const router = Router();

router.post('/register', async (req, res) => {
    try {
        const reqObject = req.body;
        const { email, password } = loginSchema.parse(reqObject);

        const bcryptPass = hashSync(password, 10);

        // PostgreSQL: Use $1, $2 for variables and RETURNING to get the new ID
        const result = await pool.query(
            'INSERT INTO USERS (email, bcryptedPass) VALUES ($1, $2) RETURNING uid', 
            [email, bcryptPass]
        );

        return res.status(200).json({ insertId: result.rows[0].uid });
    } catch (error) {
        console.log(error);
        if (error instanceof ZodError)
            return res.status(400).json({ error: 'Validation Failed' });
        else
            return res.status(400).json({ error: 'Something went wrong' });
    }
});

router.post('/login', async (req, res) => {
    try {
        const reqObject = req.body;
        const { email, password } = loginSchema.parse(reqObject);

        // PostgreSQL: Data is returned inside the .rows array
        const result = await pool.query(
            'SELECT uid, bcryptedPass FROM USERS WHERE email=$1', 
            [email]
        );

        if (result.rows.length === 1) {
            const { uid, bcryptedPass } = result.rows[0];
            const passMatched = compareSync(password, bcryptedPass);

            if (passMatched) {
                const jwtToken = jwt.sign({ email: email, uid: uid }, process.env.AUTH_SECRET);
                return res.status(200).json({ token: jwtToken, data: { uid: uid, email: email } });
            } else {
                return res.status(401).json({ error: 'Credential is Invalid' });
            }
        } else {
            return res.status(404).json({ error: 'User does not exist' });
        }
    } catch (error) {
        console.log(error);
        if (error instanceof ZodError)
            return res.status(400).json({ error: 'Validation Failed' });
        else
            return res.status(400).json({ error: 'Something went wrong' });
    }
});

router.post('/sendverifycode', async (req, res) => {
    try {
        const reqObject = req.body;
        const { email, password } = loginSchema.pick({ email: true, password: true }).parse(reqObject);

        const userDetailsRes = await pool.query('SELECT uid, bcryptedPass FROM USERS WHERE email=$1', [email]);

        if (userDetailsRes.rows.length === 1) {
            const { uid, bcryptedPass } = userDetailsRes.rows[0];
            const otpCode = generateSecureOTP();
            const bcryptCode = hashSync(otpCode, 10);

            const newPasswordMatchedExisting = compareSync(password, bcryptedPass);

            if (!newPasswordMatchedExisting) {
                const fetchVerifyCodeDetails = await pool.query(
                    'SELECT dailyLimit FROM verificationCode WHERE uid=$1', 
                    [uid]
                );

                if (fetchVerifyCodeDetails.rows.length === 1) {
                    const { dailyLimit } = fetchVerifyCodeDetails.rows[0];

                    if (dailyLimit === 0) {
                        return res.status(429).json({ error: 'You have reached the maximum limit, please try again tomorrow' });
                    }

                    // BUG FIX: Added 'WHERE uid=$3' to prevent updating every single row in the table
                    await pool.query(
                        'UPDATE verificationCode SET dailyLimit=$1, bcryptedCode=$2 WHERE uid=$3', 
                        [(dailyLimit - 1), bcryptCode, uid]
                    );
                } else {
                    await pool.query(
                        'INSERT INTO verificationCode (uid, bcryptedCode) VALUES ($1, $2)', 
                        [uid, bcryptCode]
                    );
                }

                let mailOptions = {
                    from: 'adiprasadenterprise@gmail.com',
                    to: email,
                    subject: 'Thanks for Reaching Out to Us!',
                    // Keeping your HTML as is...
                    html: `<div style="font-family: Arial, sans-serif; margin: 0; padding: 0;">
                <div style="max-width: 600px; margin: 30px auto; background: #ffffff; border: 1px solid #e0e0e0; border-top: 5px solid #f97316; padding: 20px;">
                <div style="font-size: 15px; color: #333333; line-height: 1.6;">
                    <p>Hi ${email},</p>
                    <h2>${otpCode}</h2>
                    <p>
                    Thank you for contacting us! We’ve received your message and want to let you know that your inquiry is important to us. A member of our team will review your submission and get back to you as soon as possible—typically within 24–48 hours.
                    </p>
                    <p>
                    In the meantime, if you have any additional information to share or urgent concerns, feel free to reply directly to this email.
                    </p>
                    <p>
                    We appreciate your patience and look forward to assisting you.
                    </p>
                    <p>
                    Warm regards,<br>
                    Customer Support Team<br>
                    ADI PRASAD ENTERPRISES
                    </p>

                    <a href="https://adiprasadenterprises.vercel.app/" style="display: inline-block; margin-top: 20px; padding: 12px 20px; background-color: #f97316; color: #ffffff; text-decoration: none; font-weight: bold; border-radius: 4px;">
                    Visit Our Website
                    </a>
                </div>
            </div>`
                };

                if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
                    return res.status(500).json({ error: 'Email service is not configured. Please set EMAIL_USER and EMAIL_PASS in .env.' });
                }

                let transporter = createTransport({
                    service: 'gmail',
                    auth: {
                        user: process.env.EMAIL_USER, // Moved to .env for security
                        pass: process.env.EMAIL_PASS  // Moved to .env for security
                    }
                });

                await transporter.sendMail(mailOptions);
                return res.status(200).json({ success: true });
            } else {
                return res.status(401).json({ error: 'New password cannot be the same as your current password.' });
            }
        } else {
            return res.status(404).json({ error: 'User does not exist' });
        }
    } catch (error) {
        console.log(error);
        if (error instanceof ZodError)
            return res.status(400).json({ error: 'Validation Failed' });
        else
            return res.status(400).json({ error: 'Something went wrong' });
    }
});

router.put('/resetpass', async (req, res) => {
    // PostgreSQL: Get a dedicated client for the transaction
    const client = await pool.connect(); 
    try {
        const reqObject = req.body;
        const { email, password, otpCode } = fgPassSchema.parse(reqObject);

        const userDetailsRes = await client.query('SELECT uid FROM USERS WHERE email=$1', [email]);

        if (userDetailsRes.rows.length === 1) {
            const { uid } = userDetailsRes.rows[0];
            
            // PostgreSQL: Interval syntax requires quotes around the string
            const userOtpRes = await client.query(
                "SELECT bcryptedCode, createdAt, createdAt + INTERVAL '20 minutes' AS expiresAt FROM VerificationCode WHERE uid=$1", 
                [uid]
            );

            if (userOtpRes.rows.length === 1) {
                const { bcryptedCode, createdAt, expiresAt } = userOtpRes.rows[0];

                if (createdAt < expiresAt) {
                    const otpMatched = compareSync(otpCode, bcryptedCode);

                    if (otpMatched) {
                        const bcryptNewPass = hashSync(password, 10);
                        
                        // PostgreSQL: Transaction syntax
                        await client.query('BEGIN'); 

                        await client.query('UPDATE USERS SET bcryptedPass=$1 WHERE uid=$2', [bcryptNewPass, uid]);
                        await client.query('DELETE FROM VerificationCode WHERE uid=$1', [uid]);

                        await client.query('COMMIT'); 

                        return res.status(200).json({ success: true });
                    } else {
                        return res.status(401).json({ error: 'Otp does not match' });
                    }
                } else {
                    return res.status(401).json({ error: 'Verification code is expired. Please try again' });
                }
            } else {
                return res.status(400).json({ error: 'Otp details do not exist' });
            }
        } else {
            return res.status(401).json({ error: 'User does not exist' });
        }
    } catch (error) {
        await client.query('ROLLBACK'); 
        console.log(error);
        if (error instanceof ZodError)
            return res.status(400).json({ error: 'Validation Failed' });
        else
            return res.status(400).json({ error: 'Something went wrong' });
    } finally {
        client.release();
    }
});

export default router;