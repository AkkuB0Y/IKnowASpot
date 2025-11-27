import MapComponent from "@/components/Map";
import { getSpots } from "@/actions/spots";

export const dynamic = 'force-dynamic';

export default async function Home() {
  const { data: spots } = await getSpots();

  return (
    <main className="flex min-h-screen flex-col items-center justify-between">
      <div className="w-full h-screen relative">
        <div className="absolute top-4 left-4 z-10 bg-white p-4 rounded-lg shadow-md">
          <h1 className="text-2xl font-bold mb-2 text-gray-900">Niche Spots</h1>
          <p className="text-gray-900">Find cool spots near you.</p>
        </div>
        <MapComponent initialSpots={spots || []} />
      </div>
    </main>
  );
}
