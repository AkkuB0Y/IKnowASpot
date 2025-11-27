import { prisma } from '../src/lib/prisma';

async function main() {
    try {
        console.log('Checking for Spot table...');
        const count = await prisma.spot.count();
        console.log(`Spot table exists. Count: ${count}`);
    } catch (e) {
        console.error('Table verification failed:', e);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

main();
