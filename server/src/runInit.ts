import { initDB } from './db';

const run = async () => {
    await initDB();
    process.exit(0);
};

run();
