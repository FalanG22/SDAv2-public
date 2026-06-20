"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
Object.defineProperty(exports, "__esModule", { value: true });
const db_1 = require("./db");
const migrate = () => __awaiter(void 0, void 0, void 0, function* () {
    try {
        console.log('Migrating Customer Tickets/CRM Tracking...');
        // 1. CustomerTickets table
        yield (0, db_1.query)(`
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
    }
    catch (e) {
        console.error('Migration failed:', e);
        process.exit(1);
    }
});
migrate();
