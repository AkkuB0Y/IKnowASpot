import { prisma } from '../src/lib/prisma';

async function main() {
    try {
        console.log('Connecting to database...');
        await prisma.$connect();
        console.log('Connected successfully!');
        // Try to query even if table doesn't exist, it should throw a specific error
        // or if migration worked partially, it might work.
        // But since migration was killed, tables might not exist.
        // So we just test connection for now.
    } catch (e) {
        console.error('Connection failed:', e);
    } finally {
        await prisma.$disconnect();
    }
}

main();
