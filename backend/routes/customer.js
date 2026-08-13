import { Router } from "express";
import jwt from 'jsonwebtoken';
import { ZodError } from "zod";
import pool from "../utils/dbConnect.js";
import { customerSchema } from "../schemas/Customer.schema.js";

const router = Router();

router.post('/addCustomer', async (req, res) => {
    let client;
    try {
        const reqObject = req.body; // Removed 'await' since req.body is already parsed by express.json()

        const token = reqObject.token;
        jwt.verify(token, process.env.AUTH_SECRET);

        const customerData = customerSchema.parse(reqObject.data);
        const { custName, addresses, attendees, custEmail, GSTIN } = customerData;

        // PostgreSQL: Use client for transactions
        client = await pool.connect();
        await client.query('BEGIN');

        // PostgreSQL: Use $1, $2 and RETURNING to get the generated ID
        const insertCus = await client.query(
            'INSERT INTO Customer (custName, custEmail, GSTIN) VALUES ($1, $2, $3) RETURNING custId;', 
            [custName, custEmail, GSTIN]
        );

        // PostgreSQL: Check rowCount instead of affectedRows
        if (insertCus.rowCount === 1 && insertCus.rows[0].custid) {
            const custId = insertCus.rows[0].custid; // Note: Postgres lowercases returned column names by default

            for (let addrIndex = 0; addrIndex < addresses.length; addrIndex++) {
                const { addrType, addrLine1, addrLine2, country, state, city, district, zipCode } = addresses[addrIndex];

                const insertCusAddr = await client.query(
                    'INSERT INTO CustomerAddr (custId, addrType, addrLine1, addrLine2, countryId, stateId, cityId, district, zipCode) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9);', 
                    [custId, addrType, addrLine1, addrLine2, country.id, state.id, city.id, district, zipCode]
                );

                if (insertCusAddr.rowCount !== 1) {
                    throw new Error('Failed to Insert Addresses');
                }
            }

            for (let attnIndex = 0; attnIndex < attendees.length; attnIndex++) {
                const { title, name, mobNo } = attendees[attnIndex];

                const insertCusAttn = await client.query(
                    'INSERT INTO CustomerAttn (custId, title, name, mobNo) VALUES ($1, $2, $3, $4);', 
                    [custId, title, name, mobNo]
                );

                if (insertCusAttn.rowCount !== 1) {
                    throw new Error('Failed to Insert Attendees');
                }
            }

            await client.query('COMMIT');
            return res.status(200).json({ success: true });
        }

        throw new Error('Unable to create customer');
    } catch (error) {
        console.log('Error', error);

        if (client) await client.query('ROLLBACK');

        if (error instanceof ZodError) {
            return res.status(400).json({ error: 'Validation Failed' });
        } else if (error instanceof jwt.JsonWebTokenError) {
            return res.status(401).json({ error: 'Unauthorized Access' });
        } else if (error instanceof jwt.TokenExpiredError) {
            return res.status(401).json({ error: 'Token Expired' });
        } else {
            // PostgreSQL: Unique violation error code is '23505' (MySQL was 'ER_DUP_ENTRY')
            if (error.code === '23505') {
                return res.status(400).json({ error: 'Company Already Exists' });
            }

            return res.status(400).json({ error: error.message || error });
        }
    } finally {
        if (client) client.release();
    }
});

router.get('/getCustomers', async (req, res) => {
    try {
        const token = req.query?.token;

        if (typeof token !== 'string') throw new Error('Invalid Token');

        jwt.verify(token, process.env.AUTH_SECRET);

        // PostgreSQL BUG FIX: Changed "Billing" (double quotes) to 'Billing' (single quotes). 
        // Postgres strictly uses double quotes for column names and single quotes for string text.
        const result = await pool.query(
            `SELECT C.custId, C.custName, C.GSTIN, C.custEmail, CI.cityName, S.stateName 
             FROM Customer C 
             INNER JOIN CustomerAddr CA ON C.custId = CA.custId AND CA.addrType = 'Billing' 
             INNER JOIN Cities CI ON CA.cityId = CI.cityId 
             INNER JOIN States S ON CI.stateId = S.stateId;`
        );

        // PostgreSQL: Return the rows array
        return res.status(200).json(result.rows);
    } catch (error) {
        console.log('Error', error);

        if (error instanceof jwt.JsonWebTokenError) {
            return res.status(401).json({ error: 'Unauthorized Access' });
        } else if (error instanceof jwt.TokenExpiredError) {
            return res.status(401).json({ error: 'Token Expired' });
        } else {
            if (error instanceof Error) return res.status(400).json({ error: error.message });
            return res.status(400).json({ error });
        }
    }
});

router.get('/getCustomerDetails', async (req, res) => {
    try {
        const token = req.query?.token?.toString();
        const custId = req.query?.custId?.toString();

        if (!token) throw new Error('Invalid Token');
        if (!custId) throw new Error('Customer Id parsing Failed');

        jwt.verify(token, process.env.AUTH_SECRET);

        const custDetails = await pool.query(
            'SELECT custName, custEmail, GSTIN, createdAt FROM Customer WHERE custId = $1;', 
            [custId]
        );

        if (custDetails.rows.length === 1) {
            const custAddrDetails = await pool.query(
                `SELECT CA.addrId, CA.addrType, CA.addrLine1, CA.addrLine2, 
                        C.cityId, C.cityName, S.stateId, S.stateName, 
                        CO.countryId, CO.countryName, CA.district, CA.zipCode 
                 FROM CustomerAddr CA 
                 INNER JOIN Cities C ON CA.cityId = C.cityId 
                 INNER JOIN States S ON C.stateId = S.stateId 
                 INNER JOIN Countries CO ON S.countryId = CO.countryId 
                 WHERE custId = $1;`, 
                [custId]
            );

            if (custAddrDetails.rows.length > 0) {
                const custAttnDetails = await pool.query(
                    'SELECT attnId, title, name, mobNo FROM CustomerAttn WHERE custId = $1;', 
                    [custId]
                );

                let addresses = [];
                custAddrDetails.rows.forEach((addr) => {
                    addresses.push({
                        addrId: addr.addrid, // Postgres lowercases returned columns
                        addrType: addr.addrtype,
                        addrLine1: addr.addrline1,
                        addrLine2: addr.addrline2,
                        country: {
                            id: addr.countryid,
                            name: addr.countryname
                        },
                        state: {
                            id: addr.stateid,
                            name: addr.statename
                        },
                        city: {
                            id: addr.cityid,
                            name: addr.cityname
                        },
                        district: addr.district,
                        zipCode: addr.zipcode
                    });
                });
                
                let attendees = [];
                custAttnDetails.rows.forEach((attn) => {
                    attendees.push({
                        attnId: attn.attnid,
                        title: attn.title,
                        name: attn.name,
                        mobNo: attn.mobno
                    });
                });

                const customerObj = customerSchema.parse({
                    custName: custDetails.rows[0].custname,
                    custEmail: custDetails.rows[0].custemail,
                    addresses: addresses,
                    attendees: attendees,
                    GSTIN: custDetails.rows[0].gstin,
                    createdAt: custDetails.rows[0].createdat
                });

                return res.status(200).json(customerObj);
            }

            return res.status(404).json({ error: 'Customer address details not found' });
        }

        return res.status(404).json({ error: 'Customer not found' });

    } catch (error) {
        console.log('Error', error);

        if (error instanceof jwt.JsonWebTokenError) {
            return res.status(401).json({ error: 'Unauthorized Access' });
        } else if (error instanceof jwt.TokenExpiredError) {
            return res.status(401).json({ error: 'Token Expired' });
        } else {
            if (error instanceof Error) return res.status(400).json({ error: error.message });
            return res.status(400).json({ error });
        }
    }
});

export default router;