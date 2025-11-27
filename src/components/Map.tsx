"use client";

import React, { useState, useCallback, useRef, useEffect } from 'react';
import Map, { NavigationControl, Marker, Popup, MapLayerMouseEvent, MapRef, useControl } from 'react-map-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import '@mapbox/mapbox-gl-geocoder/dist/mapbox-gl-geocoder.css';
import MapboxGeocoder from '@mapbox/mapbox-gl-geocoder';
import { MapPin, Plus, Image as ImageIcon, X, Trash2, LogIn, LogOut, Github, Chrome, Shield, Heart, Search } from 'lucide-react';
import { createSpot, deleteSpot, toggleLike } from '@/actions/spots';
import { useRouter } from 'next/navigation';
import { CldUploadWidget } from 'next-cloudinary';
import { useSession, signIn, signOut } from "next-auth/react";

interface Spot {
  id: string;
  title: string;
  description: string | null;
  image_url: string | null;
  latitude: number;
  longitude: number;
  address: string | null;
  author_name: string | null;
  author_id: string | null;
  like_count: number;
  is_liked: boolean;
}

interface MapComponentProps {
  initialSpots: Spot[];
}

// Geocoder Control Component
const GeocoderControl = () => {
  const mapboxToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
  useControl(
    () => {
      const ctrl = new MapboxGeocoder({
        accessToken: mapboxToken || '',
        marker: false,
        collapsed: true,
      });
      return ctrl as any;
    },
    { position: 'top-left' }
  );
  return null;
};

export default function MapComponent({ initialSpots }: MapComponentProps) {
  const mapboxToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
  const router = useRouter();
  const { data: session } = useSession();
  const mapRef = useRef<MapRef>(null);
  const [spots, setSpots] = useState<Spot[]>(initialSpots);
  const [visibleSpots, setVisibleSpots] = useState<Spot[]>(initialSpots);
  const [newSpotLocation, setNewSpotLocation] = useState<{ lat: number, lng: number, address?: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);

  const isAdmin = (session?.user as any)?.role === 'admin';
  const userId = (session?.user as any)?.id;

  // Filter spots when map moves
  const updateVisibleSpots = useCallback(() => {
    if (!mapRef.current) return;

    const bounds = mapRef.current.getMap().getBounds();
    if (!bounds) return;

    const filtered = spots.filter(spot =>
      bounds.contains([spot.longitude, spot.latitude])
    );

    // Sort by likes descending
    filtered.sort((a, b) => b.like_count - a.like_count);

    setVisibleSpots(filtered);
  }, [spots]);

  // Initial filter on load
  useEffect(() => {
    updateVisibleSpots();
  }, [updateVisibleSpots]);

  // Geolocation on mount
  useEffect(() => {
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          mapRef.current?.flyTo({
            center: [position.coords.longitude, position.coords.latitude],
            zoom: 14
          });
        },
        (error) => {
          console.error("Error getting location:", error);
        }
      );
    }
  }, []);

  const handleMapClick = useCallback(async (event: MapLayerMouseEvent) => {
    if (!session) return; // Any logged in user can add spots
    const { lng, lat } = event.lngLat;

    // Reverse Geocoding
    let address = '';
    try {
      const response = await fetch(
        `https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json?access_token=${mapboxToken}`
      );
      const data = await response.json();
      if (data.features && data.features.length > 0) {
        address = data.features[0].place_name;
      }
    } catch (error) {
      console.error("Error fetching address:", error);
    }

    setNewSpotLocation({ lat, lng, address });
    setUploadedImageUrl(null);
  }, [session, mapboxToken]);

  const handleLike = async (e: React.MouseEvent, spot: Spot) => {
    e.stopPropagation();
    if (!session) {
      alert("Please login to like spots!");
      return;
    }

    // Optimistic update
    const updatedSpots = spots.map(s => {
      if (s.id === spot.id) {
        return {
          ...s,
          is_liked: !s.is_liked,
          like_count: s.is_liked ? s.like_count - 1 : s.like_count + 1
        };
      }
      return s;
    });
    setSpots(updatedSpots);

    const result = await toggleLike(spot.id);
    if (!result.success) {
      // Revert if failed
      setSpots(spots);
      alert("Failed to update like");
    } else {
      router.refresh();
    }
  };

  const handleAddSpot = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!newSpotLocation) return;

    setIsSubmitting(true);
    const formData = new FormData(e.currentTarget);
    const title = formData.get('title') as string;
    const description = formData.get('description') as string;
    const address = formData.get('address') as string;

    const result = await createSpot({
      title,
      description,
      latitude: newSpotLocation.lat,
      longitude: newSpotLocation.lng,
      image_url: uploadedImageUrl || undefined,
      address,
    });

    if (result.success && result.data) {
      // Add new spot with default like data
      const spotData = result.data as any;
      const newSpot: Spot = {
        ...spotData,
        address: spotData.address || null,
        like_count: 0,
        is_liked: false
      };
      const updatedSpots = [newSpot, ...spots];
      setSpots(updatedSpots);
      setNewSpotLocation(null);
      setUploadedImageUrl(null);
      router.refresh();
    } else {
      alert('Failed to create spot');
    }
    setIsSubmitting(false);
  };

  const handleDeleteSpot = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!confirm('Are you sure you want to delete this spot?')) return;

    const result = await deleteSpot(id);
    if (result.success) {
      const updatedSpots = spots.filter(s => s.id !== id);
      setSpots(updatedSpots);
      router.refresh();
    } else {
      alert('Failed to delete spot');
    }
  };

  const flyToSpot = (spot: Spot) => {
    mapRef.current?.flyTo({ center: [spot.longitude, spot.latitude], zoom: 15 });
  };

  if (!mapboxToken) {
    return (
      <div className="flex items-center justify-center h-full bg-gray-100 text-gray-500">
        <p>Mapbox token not found. Please add NEXT_PUBLIC_MAPBOX_TOKEN to your .env.local file.</p>
      </div>
    );
  }

  return (
    <div className="flex w-full h-full">
      {/* Sidebar */}
      <div className="w-80 h-full bg-white shadow-xl z-10 overflow-y-auto flex-shrink-0 border-r border-gray-200 hidden md:block flex flex-col">
        <div className="p-4 border-b sticky top-0 bg-white z-10 flex justify-between items-center">
          <div>
            <h2 className="text-xl font-bold text-gray-900">Niche Spots</h2>
            <p className="text-xs text-gray-500">Visible: {visibleSpots.length}</p>
          </div>
          {session ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-600 truncate max-w-[80px]">{session.user?.name}</span>
              <button
                onClick={() => signOut()}
                className="text-xs flex items-center gap-1 text-red-600 hover:bg-red-50 px-2 py-1 rounded"
              >
                <LogOut size={14} />
              </button>
            </div>
          ) : (
            <div className="flex gap-1">
              <button
                onClick={() => signIn('github')}
                className="text-xs flex items-center gap-1 text-gray-700 hover:bg-gray-100 px-2 py-1 rounded border"
                title="Sign in with GitHub"
              >
                <Github size={14} />
              </button>
              <button
                onClick={() => signIn('google')}
                className="text-xs flex items-center gap-1 text-blue-600 hover:bg-blue-50 px-2 py-1 rounded border border-blue-100"
                title="Sign in with Google"
              >
                <Chrome size={14} />
              </button>
              <button
                onClick={() => signIn()}
                className="text-xs flex items-center gap-1 text-gray-600 hover:bg-gray-100 px-2 py-1 rounded border"
                title="Admin / Other Login"
              >
                <Shield size={14} />
              </button>
            </div>
          )}
        </div>

        <div className="p-4 space-y-4 flex-grow">
          {visibleSpots.length === 0 ? (
            <p className="text-gray-500 text-center py-8">No spots in this area.</p>
          ) : (
            visibleSpots.map(spot => (
              <div
                key={spot.id}
                className="border rounded-lg overflow-hidden hover:shadow-md transition-shadow cursor-pointer bg-gray-50 relative group"
                onClick={() => flyToSpot(spot)}
              >
                {spot.image_url && (
                  <img src={spot.image_url} alt={spot.title} className="w-full h-32 object-cover" />
                )}
                <div className="p-3">
                  <div className="flex justify-between items-start">
                    <h3 className="font-bold text-gray-900">{spot.title}</h3>
                    <button
                      onClick={(e) => handleLike(e, spot)}
                      className={`flex items-center gap-1 text-xs px-2 py-1 rounded-full border transition-colors ${spot.is_liked ? 'bg-red-50 border-red-200 text-red-600' : 'bg-gray-50 border-gray-200 text-gray-500 hover:bg-gray-100'}`}
                    >
                      <Heart size={12} fill={spot.is_liked ? "currentColor" : "none"} />
                      {spot.like_count}
                    </button>
                  </div>
                  {spot.address && (
                    <p className="text-xs text-gray-500 mt-1 flex items-center gap-1">
                      <MapPin size={10} /> {spot.address}
                    </p>
                  )}
                  {spot.description && <p className="text-sm text-gray-600 mt-1">{spot.description}</p>}
                  {spot.author_name && (
                    <p className="text-xs text-gray-400 mt-2">Added by {spot.author_name}</p>
                  )}
                </div>
                {(isAdmin || (session && spot.author_id === userId)) && (
                  <button
                    onClick={(e) => handleDeleteSpot(e, spot.id)}
                    className="absolute top-2 right-2 bg-white p-1.5 rounded-full shadow-md text-red-500 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-50"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        {!session && (
          <div className="p-4 bg-blue-50 text-xs text-blue-800 border-t">
            <p>Login to add spots.</p>
          </div>
        )}
      </div>

      {/* Map */}
      <div className="flex-grow h-full relative">
        <Map
          ref={mapRef}
          initialViewState={{
            longitude: -79.3832,
            latitude: 43.6532,
            zoom: 12
          }}
          style={{ width: '100%', height: '100%' }}
          mapStyle="mapbox://styles/mapbox/streets-v11"
          mapboxAccessToken={mapboxToken}
          onClick={handleMapClick}
          onMoveEnd={updateVisibleSpots}
          onLoad={updateVisibleSpots}
          cursor={session ? 'crosshair' : 'grab'}
        >
          <GeocoderControl />
          <NavigationControl position="top-right" />

          {/* Existing Spots */}
          {spots.map((spot) => (
            <Marker
              key={spot.id}
              longitude={spot.longitude}
              latitude={spot.latitude}
              anchor="bottom"
            >
              <div
                className="group relative cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  flyToSpot(spot);
                }}
              >
                <MapPin className="text-red-500 w-8 h-8 drop-shadow-md transition-transform hover:scale-110" fill="currentColor" />
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block bg-white p-2 rounded shadow-lg whitespace-nowrap z-50 min-w-[150px]">
                  {spot.image_url && (
                    <img src={spot.image_url} alt={spot.title} className="w-full h-24 object-cover rounded-t mb-1" />
                  )}
                  <div className="px-1">
                    <div className="flex justify-between items-center gap-2">
                      <p className="font-bold text-sm text-gray-900">{spot.title}</p>
                      <div className="flex items-center gap-1 text-xs text-red-500 font-medium">
                        <Heart size={10} fill="currentColor" /> {spot.like_count}
                      </div>
                    </div>
                    {spot.address && (
                      <p className="text-xs text-gray-500 mt-1 truncate max-w-[180px]">{spot.address}</p>
                    )}
                    {spot.description && <p className="text-xs text-gray-600">{spot.description}</p>}
                    {spot.author_name && (
                      <p className="text-xs text-gray-400 mt-1">By {spot.author_name}</p>
                    )}
                  </div>
                </div>
              </div>
            </Marker>
          ))}

          {/* New Spot Popup */}
          {newSpotLocation && (
            <Popup
              longitude={newSpotLocation.lng}
              latitude={newSpotLocation.lat}
              anchor="bottom"
              onClose={() => setNewSpotLocation(null)}
              closeOnClick={false}
              closeButton={false}
              className="z-50"
            >
              <div className="p-4 min-w-[300px] relative rounded-lg">
                <button
                  onClick={() => setNewSpotLocation(null)}
                  className="absolute top-2 right-2 p-1 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100 transition-colors"
                >
                  <X size={18} />
                </button>
                <h3 className="font-bold mb-3 text-gray-900 pr-8">Add New Spot</h3>
                <form onSubmit={handleAddSpot} className="flex flex-col gap-3">
                  <input
                    name="title"
                    placeholder="Spot Name"
                    required
                    className="border p-2 rounded text-sm text-gray-900 w-full"
                    autoFocus
                  />
                  <input
                    name="address"
                    placeholder="Address"
                    defaultValue={newSpotLocation.address || ''}
                    className="border p-2 rounded text-sm text-gray-900 w-full bg-gray-50"
                  />
                  <textarea
                    name="description"
                    placeholder="Note (e.g. Must visit park!)"
                    className="border p-2 rounded text-sm text-gray-900 w-full resize-none"
                    rows={3}
                  />

                  <CldUploadWidget
                    uploadPreset={process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET}
                    onSuccess={(result: any) => {
                      setUploadedImageUrl(result.info.secure_url);
                    }}
                  >
                    {({ open }) => {
                      return (
                        <button
                          type="button"
                          onClick={() => open()}
                          className="text-xs bg-gray-50 hover:bg-gray-100 text-gray-700 py-2 px-3 rounded flex items-center justify-center gap-2 border w-full transition-colors"
                        >
                          <ImageIcon size={14} />
                          {uploadedImageUrl ? 'Change Image' : 'Upload Image'}
                        </button>
                      );
                    }}
                  </CldUploadWidget>

                  {uploadedImageUrl && (
                    <div className="text-xs text-green-600 truncate text-center">
                      Image uploaded successfully!
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="bg-blue-600 text-white px-4 py-2 rounded text-sm hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2 font-medium transition-colors mt-1"
                  >
                    {isSubmitting ? 'Saving...' : <><Plus size={16} /> Add Spot</>}
                  </button>
                </form>
              </div>
            </Popup>
          )}
        </Map>
      </div>
    </div>
  );
}
