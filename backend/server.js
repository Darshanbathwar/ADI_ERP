import express from 'express';
import 'dotenv/config';
import customerRoute from './routes/customer.js';
import masterRoute from './routes/master.js';
import authRoute from './routes/auth.js';

const app = express();
const port = process.env.PORT || 3000;

app.use(express.json());

// Routes
app.use('/master', masterRoute);
app.use('/auth', authRoute);
app.use('/customer', customerRoute);

app.get('/', (req, res) => {
    console.log('Hello World');
    res.status(200).json({ success: true });
});

app.listen(port, '0.0.0.0', () => {
    console.log(`Application listening on port ${port}`);
});