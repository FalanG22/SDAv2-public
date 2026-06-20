import { query } from './db';

const migrate = async () => {
    try {
        console.log('Migrating Customer Tickets/CRM Tracking...');

        // 1. CustomerTickets table
        await query(`
            CREATE TABLE IF NOT EXISTS CustomerTickets (
                ID SERIAL PRIMARY KEY,
                empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
                CustomerID INTEGER NOT NULL REFERENCES Customers(id) ON DELETE CASCADE,
                CreatedByID INTEGER REFERENCES Users(id) ON DELETE SET NULL,
                Title VARCHAR(200) NOT NULL,
                Description TEXT,
                Type VARCHAR(50) DEFAULT 'Note', -- Note, Task, Reminder, FollowUp
                Status VARCHAR(50) DEFAULT 'Open', -- Open, InProgress, Completed, Cancelled
                Priority VARCHAR(50) DEFAULT 'Medium', -- Low, Medium, High
                DueDate DATE,
                CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UpdatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        console.log('CustomerTickets table created.');

        process.exit(0);
    } catch (e) {
        console.error('Migration failed:', e);
        process.exit(1);
    }
};

migrate();
