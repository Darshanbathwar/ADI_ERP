import pg from 'pg';
const { Pool } = pg;

const pool = new Pool({
    host: 'localhost',
    port: 5432,             // Changed from MySQL (3306) to PostgreSQL (5432)
    database: 'adi_erp',  // Note: Earlier you were using 'adi_erp', make sure this matches!
    user: 'postgres',       // Note: Postgres default user is usually 'postgres', not 'root'
    password: 'darshan'
});

export default pool;