'use server'

import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { revalidatePath } from "next/cache";

export async function getSpots() {
    try {
        const session = await getServerSession(authOptions);
        const userId = (session?.user as any)?.id;

        const spots = await prisma.spot.findMany({
            include: {
                ratings: true,
                likes: true,
            },
            orderBy: {
                created_at: 'desc'
            }
        });

        // Transform data to include like_count and is_liked
        const spotsWithLikes = spots.map(spot => ({
            ...spot,
            like_count: spot.likes.length,
            is_liked: userId ? spot.likes.some(like => like.user_id === userId) : false,
            likes: undefined // Remove raw likes array to keep payload clean
        }));

        return { success: true, data: spotsWithLikes };
    } catch (error) {
        console.error('Error fetching spots:', error);
        return { success: false, error: 'Failed to fetch spots' };
    }
}

export async function toggleLike(spotId: string) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return { success: false, error: 'Unauthorized' };
        }

        const userId = (session.user as any).id;

        const existingLike = await prisma.like.findUnique({
            where: {
                user_id_spot_id: {
                    user_id: userId,
                    spot_id: spotId
                }
            }
        });

        if (existingLike) {
            await prisma.like.delete({
                where: { id: existingLike.id }
            });
        } else {
            await prisma.like.create({
                data: {
                    user_id: userId,
                    spot_id: spotId
                }
            });
        }

        revalidatePath('/');
        return { success: true };
    } catch (error) {
        console.error('Error toggling like:', error);
        return { success: false, error: 'Failed to toggle like' };
    }
}

export async function createSpot(data: { title: string; description: string; latitude: number; longitude: number; image_url?: string; address?: string }) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return { success: false, error: 'Unauthorized' };
        }

        const spot = await prisma.spot.create({
            data: {
                title: data.title,
                description: data.description,
                latitude: data.latitude,
                longitude: data.longitude,
                image_url: data.image_url,
                address: data.address,
                author_name: session.user.name || 'Anonymous',
                author_id: (session.user as any).id,
            }
        });
        revalidatePath('/');
        return { success: true, data: spot };
    } catch (error) {
        console.error('Error creating spot:', error);
        return { success: false, error: 'Failed to create spot' };
    }
}

export async function deleteSpot(id: string) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return { success: false, error: 'Unauthorized' };
        }

        const spot = await prisma.spot.findUnique({ where: { id } });
        if (!spot) return { success: false, error: 'Spot not found' };

        const isAdmin = (session.user as any).role === 'admin';
        const isAuthor = spot.author_id === (session.user as any).id;

        if (!isAdmin && !isAuthor) {
            return { success: false, error: 'Unauthorized' };
        }

        await prisma.spot.delete({
            where: { id }
        });
        revalidatePath('/');
        return { success: true };
    } catch (error) {
        console.error('Error deleting spot:', error);
        return { success: false, error: 'Failed to delete spot' };
    }
}
