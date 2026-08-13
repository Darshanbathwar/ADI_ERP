import { Router } from 'express';
import pool from '../utils/dbConnect.js';

const router = Router();

// /api/master
//     /currencies
//     /uom
//     /payment-terms
//     /gst-rates
//     /customer-types

router.get('/countries', async (req, res) => {
    try {
        // PostgreSQL: Use result.rows instead of array destructuring
        // Added ORDER BY name for a better frontend dropdown experience
        const result = await pool.query('SELECT * FROM countries ORDER BY name ASC;');
        
        if (result.rows.length > 0) {
            return res.status(200).json(result.rows);
        } else {
            return res.status(404).json({ error: 'No countries found' });
        }
    } catch (error) {
        console.log(error);
        return res.status(400).json({ error: error.message  });
    }
});

router.get('/states', async (req, res) => {
    try {
        const countryId = req.query?.countryId;

        if (!countryId) throw new Error('Country ID is required');

        // PostgreSQL: Use $1 for variables. 
        // Note: The official dataset uses 'country_id', not 'countryId'
        const result = await pool.query(
            'SELECT * FROM states WHERE country_id = $1 ORDER BY name ASC;', 
            [countryId]
        );

        if (result.rows.length > 0) {
            return res.status(200).json(result.rows);
        } else {
            return res.status(404).json({ error: 'Country does not exist or has no states' });
        }
    } catch (error) {
        console.log(error);
        return res.status(400).json({ error: error.message || 'Something went wrong' });
    }
});

router.get('/cities', async (req, res) => {
    try {
        const stateId = req.query?.stateId;

        if (!stateId) throw new Error('State ID is required');

        // PostgreSQL: Use $1 for variables.
        // Note: The official dataset uses 'state_id', not 'stateId'
        const result = await pool.query(
            'SELECT * FROM cities WHERE state_id = $1 ORDER BY name ASC;', 
            [stateId]
        );

        if (result.rows.length > 0) {
            return res.status(200).json(result.rows);
        } else {
            return res.status(404).json({ error: 'State does not exist or has no cities' });
        }
    } catch (error) {
        console.log(error);
        return res.status(400).json({ error: error.message || 'Something went wrong' });
    }
});

export default router;