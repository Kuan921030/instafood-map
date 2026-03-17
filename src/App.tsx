/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { GoogleGenAI } from "@google/genai";
import { importLibrary, setOptions } from "@googlemaps/js-api-loader";
import { 
  MapPin, 
  Search, 
  Star, 
  ExternalLink, 
  Loader2, 
  Utensils,
  Navigation,
  Zap,
  ArrowUpRight,
  Quote,
  TrendingUp,
  Award,
  DollarSign,
  Camera,
  Bike,
  Car
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// Utility for tailwind classes
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Types
interface ReviewSnippet {
  text: string;
  author: string;
  rating: number;
  relativeTime: string;
}

interface Restaurant {
  id: string;
  name: string;
  address?: string;
  lat: number;
  lng: number;

  // Real Google Signals
  rating: number;
  userRatingsTotal: number;
  priceLevel?: number;
  reviews: ReviewSnippet[];
  
  // Computed Scores
  qualityScore: number;     // normalized 0-1
  popularityScore: number;  // normalized 0-1
  proximityScore: number;   // normalized 0-1
  keywordScore: number;     // normalized 0-1
  finalScore: number;       // normalized 0-1

  // Social Signal Tags (Explainable)
  tags: string[];           // e.g. ["🔥 Popular Nearby", "📸 Photo Worthy"]
  
  // UI & Metadata
  googleMapsUri: string;
  images: string[];
  distance?: number;
  walkingTime?: number;
  bikeTime?: number;
  driveTime?: number;
  timeLabel?: string;
  description?: string;
  priceRange: 'under200' | '200to500' | '500to1000' | '1000plus' | 'unknown';
  mealModes: MealMode[];
  isValidated?: boolean;
  aiSummary?: string;
  isAiVerified?: boolean;
  resultTier?: 'bestNearby' | 'worthDetour';
  group?: 'nearby' | 'trending';
  clusterId?: string;
}

interface Cluster {
  id: string;
  center: { lat: number; lng: number };
  restaurants: Restaurant[];
  size: number;
  avgFinalScore: number;
  bestScore: number;
}

type DiningMode = 'Solo' | 'Date' | 'Group' | 'Budget';
type MealMode = 'breakfastBrunch' | 'lunch' | 'dinner' | 'cafeDessert' | 'lateNight';
type PriceRange = 'all' | 'under200' | '200to500' | '500to1000' | '1000plus';

const IMAGE_CACHE: Record<string, string> = {};

const RestaurantImage = ({ 
  restaurant, 
  className 
}: { 
  restaurant: Restaurant; 
  className?: string;
}) => {
  const [imgSrc, setImgSrc] = useState<string>(() => {
    if (IMAGE_CACHE[restaurant.id]) return IMAGE_CACHE[restaurant.id];
    return restaurant.images?.[0] || `https://picsum.photos/seed/${restaurant.id}/600/400`;
  });
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    const primary = restaurant.images?.[0] || `https://picsum.photos/seed/${restaurant.id}/600/400`;
    if (primary !== imgSrc && !IMAGE_CACHE[restaurant.id]) {
      setImgSrc(primary);
      setIsLoading(true);
      setHasError(false);
    }
  }, [restaurant.images, restaurant.id]);

  const handleError = () => {
    if (hasError) return;
    setHasError(true);
    setIsLoading(false);
    setImgSrc(`https://picsum.photos/seed/${restaurant.id}/600/400`);
  };

  const handleLoad = () => {
    setIsLoading(false);
    IMAGE_CACHE[restaurant.id] = imgSrc;
  };

  return (
    <div className={cn("relative overflow-hidden bg-neutral-100", className)}>
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-neutral-100 animate-pulse">
          <Utensils className="text-neutral-300" size={24} />
        </div>
      )}
      <img
        src={imgSrc}
        alt={restaurant.name}
        className={cn(
          "w-full h-full object-cover transition-all duration-700",
          isLoading ? "opacity-0 scale-110" : "opacity-100 scale-100",
          hasError ? "grayscale opacity-50" : ""
        )}
        onLoad={handleLoad}
        onError={handleError}
        referrerPolicy="no-referrer"
      />
    </div>
  );
};

interface RestaurantCardProps {
  res: Restaurant;
  idx: number;
  isSelected: boolean;
  onClick: () => void;
}

const RestaurantCard: React.FC<RestaurantCardProps> = ({ res, idx, isSelected, onClick }) => (
  <motion.div
    layout
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    whileHover={{ y: -4 }}
    onClick={onClick}
    className={cn(
      "group relative flex flex-col bg-white rounded-[2.5rem] overflow-hidden border transition-all duration-500 cursor-pointer h-full",
      isSelected ? "border-rose-500 shadow-2xl ring-4 ring-rose-500/10" : "border-black/5 shadow-xl hover:shadow-2xl"
    )}
  >
    {/* Image Header */}
    <div className="relative h-48 overflow-hidden">
      <RestaurantImage restaurant={res} className="w-full h-full" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-60 group-hover:opacity-80 transition-opacity duration-500" />
      
      {/* Badges */}
      <div className="absolute top-4 left-4 flex flex-wrap gap-2">
        {res.tags.slice(0, 2).map(tag => (
          <div key={tag} className="px-3 py-1 bg-white/90 backdrop-blur-md rounded-full text-[10px] font-black text-neutral-900 shadow-lg flex items-center gap-1.5">
            {tag.includes('Popular') && <TrendingUp size={10} className="text-rose-500" />}
            {tag.includes('Photo') && <Camera size={10} className="text-pink-500" />}
            {tag.includes('Value') && <DollarSign size={10} className="text-emerald-500" />}
            {tag.includes('Favorite') && <Award size={10} className="text-amber-500" />}
            {tag}
          </div>
        ))}
      </div>

      <div className="absolute bottom-4 left-4 right-4 flex justify-between items-end">
        <div className="flex flex-col">
          <div className="flex items-center gap-1 text-white/90 text-[10px] font-bold uppercase tracking-wider mb-1">
            <MapPin size={10} />
            {res.distance ? `${(res.distance / 1000).toFixed(1)} km` : "Nearby"}
          </div>
          <h3 className="text-white font-black text-xl leading-tight line-clamp-1">{res.name}</h3>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="bg-white/20 backdrop-blur-md border border-white/30 px-2 py-1 rounded-xl flex items-center gap-1.5 text-white text-xs font-black">
            <Star size={12} fill="currentColor" className="text-amber-400" />
            {res.rating}
          </div>
          <div className="text-[9px] font-black text-white/60 uppercase tracking-tighter">
            {res.userRatingsTotal} reviews
          </div>
        </div>
      </div>
    </div>

    <div className="p-6 flex flex-col flex-1 space-y-4">
      {/* AI Summary or Review Snippet */}
      <div className="relative p-4 bg-neutral-50 rounded-3xl border border-black/5 overflow-hidden">
        <Quote className="absolute -top-1 -left-1 text-neutral-200 opacity-50" size={40} />
        
        {res.aiSummary ? (
          <div className="relative z-10">
            <div className="flex items-center gap-1.5 mb-2">
              <Zap size={12} className="text-rose-500" />
              <span className="text-[10px] font-black text-rose-900 uppercase tracking-wider">AI Insight</span>
            </div>
            <p className="text-[11px] text-neutral-800 leading-relaxed font-medium italic">
              "{res.aiSummary}"
            </p>
          </div>
        ) : res.reviews?.[0] ? (
          <div className="relative z-10">
            <p className="text-[11px] text-neutral-600 leading-relaxed line-clamp-3 italic">
              "{res.reviews[0].text}"
            </p>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-[9px] font-bold text-neutral-400">— {res.reviews[0].author}</span>
              <div className="flex gap-0.5">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} size={8} fill={i < res.reviews[0].rating ? "currentColor" : "none"} className={i < res.reviews[0].rating ? "text-amber-400" : "text-neutral-200"} />
                ))}
              </div>
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-neutral-400 italic">No recent reviews available.</p>
        )}
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-4 pt-2">
        <div className="flex flex-col">
          <span className="text-[9px] font-black text-neutral-400 uppercase tracking-widest mb-1">Price Level</span>
          <div className="flex gap-0.5">
            {[...Array(4)].map((_, i) => (
              <DollarSign key={i} size={12} className={cn(i < (res.priceLevel || 0) ? "text-emerald-600" : "text-neutral-200")} />
            ))}
          </div>
        </div>
        <div className="flex flex-col items-end">
          <span className="text-[9px] font-black text-neutral-400 uppercase tracking-widest mb-1">Discovery Score</span>
          <div className="px-2 py-0.5 bg-rose-500 text-white rounded-lg text-[10px] font-black">
            {Math.round(res.finalScore * 100)}
          </div>
        </div>
      </div>

      <div className="mt-auto pt-4 border-t border-black/5 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="flex flex-col items-center">
            <span className="text-[8px] font-bold text-neutral-400 uppercase">Walk</span>
            <span className="text-[10px] font-black flex items-center gap-0.5">🚶 {res.walkingTime || '?'} min</span>
          </div>
          <div className="flex flex-col items-center">
            <span className="text-[8px] font-bold text-neutral-400 uppercase">Bike</span>
            <span className="text-[10px] font-black flex items-center gap-0.5"><Bike size={10} /> {res.bikeTime || '?'} min</span>
          </div>
          <div className="flex flex-col items-center">
            <span className="text-[8px] font-bold text-neutral-400 uppercase">Drive</span>
            <span className="text-[10px] font-black flex items-center gap-0.5"><Car size={10} /> {res.driveTime || '?'} min</span>
          </div>
        </div>
        <a
          href={res.googleMapsUri}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="flex items-center gap-2 px-4 py-2 bg-neutral-900 text-white rounded-xl text-[10px] font-black hover:bg-black transition-colors shadow-lg shadow-black/10"
        >
          Maps <ArrowUpRight size={12} />
        </a>
      </div>
    </div>
  </motion.div>
);

export default function App() {
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [recommendations, setRecommendations] = useState<Restaurant[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [searchCache, setSearchCache] = useState<Record<string, { results: Restaurant[], radius: number }>>({});
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [markers, setMarkers] = useState<google.maps.marker.AdvancedMarkerElement[]>([]);
  const [centerMarker, setCenterMarker] = useState<google.maps.marker.AdvancedMarkerElement | null>(null);
  const [radiusCircle, setRadiusCircle] = useState<google.maps.Circle | null>(null);
  const [showSearchArea, setShowSearchArea] = useState(false);
  const [isSearchingArea, setIsSearchingArea] = useState(false);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [diningMode, setDiningMode] = useState<DiningMode>('Solo');
  const [activeRadius, setActiveRadius] = useState(800);
  const [clusters, setClusters] = useState<Cluster[]>([]);
  const [mealMode, setMealMode] = useState<MealMode>('lunch');
  const [priceFilter, setPriceFilter] = useState<PriceRange>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  
  const mapRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const initStartedRef = useRef(false);
  const lastSearchCenter = useRef<{ lat: number; lng: number } | null>(null);
  const centerMarkerRef = useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  const radiusCircleRef = useRef<google.maps.Circle | null>(null);
  const activeInfoWindowRef = useRef<google.maps.InfoWindow | null>(null);
  const infoWindowTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Get initial meal mode based on time
  const getInitialMealMode = (): MealMode => {
    const hour = new Date().getHours();
    if (hour >= 6 && hour < 11) return 'breakfastBrunch';
    if (hour >= 11 && hour < 15) return 'lunch';
    if (hour >= 15 && hour < 17) return 'cafeDessert';
    if (hour >= 17 && hour < 21) return 'dinner';
    return 'lateNight';
  };

  useEffect(() => {
    setMealMode(getInitialMealMode());
    // Initial user location
    getGeolocation().then(coords => setUserCoords(coords)).catch(console.error);
  }, []);

  // Initialize Google Maps
  useEffect(() => {
    if (initStartedRef.current) return;
    initStartedRef.current = true;

    // Read key from .env (VITE_ prefix required for Vite to expose it)
    const rawKey: string | undefined = (import.meta as any).env.VITE_GOOGLE_MAPS_API_KEY;
    const apiKey = rawKey?.trim();

    if (!apiKey) {
      const msg = "Missing Google Maps API Key. Please set VITE_GOOGLE_MAPS_API_KEY in .env";
      console.error(msg);
      setError(msg);
      return;
    }

    // Safe debug log — only first 6 chars, never the full key
    console.log(`Google Maps API Key detected: ${apiKey.slice(0, 6)}...`);

    if (!(window as any).__gmapsLoaderInitialized) {
      (setOptions as any)({ key: apiKey, v: "weekly" });
      (window as any).__gmapsLoaderInitialized = true;
    }

    Promise.all([
      importLibrary('maps'),
      importLibrary('places'),
      importLibrary('marker')
    ]).then(async ([{ Map }, { Autocomplete, PlacesService }]) => {
      if (mapRef.current && !map) {
        const initialMap = new Map(mapRef.current, {
          center: { lat: 25.0330, lng: 121.5654 },
          zoom: 13,
          mapId: "4504f8b37365c3d0",
          disableDefaultUI: true,
          zoomControl: true,
        });
        setMap(initialMap);

        // Setup Autocomplete
        if (searchInputRef.current) {
          const autocomplete = new Autocomplete(searchInputRef.current, {
            fields: ["geometry", "name", "formatted_address"],
            types: ["geocode"]
          });

          autocomplete.addListener("place_changed", () => {
            const place = autocomplete.getPlace();
            if (place.geometry?.location) {
              const pos = place.geometry.location.toJSON();
              initialMap.setCenter(pos);
              initialMap.setZoom(15);
              findFood('thisArea', initialMap);
            }
          });
        }
      }
    }).catch(e => {
      console.error("Error loading Google Maps:", e);
      setError("Google Maps Error: " + (e.message || "Failed to load maps library"));
    });
  }, []);

  // Track map movement
  useEffect(() => {
    if (!map) return;
    
    const listener = map.addListener('idle', () => {
      const center = map.getCenter()?.toJSON();
      if (!center) return;
      
      if (!lastSearchCenter.current) {
        lastSearchCenter.current = center;
        return;
      }
      
      const distance = Math.sqrt(
        Math.pow(center.lat - lastSearchCenter.current.lat, 2) + 
        Math.pow(center.lng - lastSearchCenter.current.lng, 2)
      );
      
      // If moved more than ~500m, show the search area button
      if (distance > 0.005) {
        setShowSearchArea(true);
      }
    });
    
    return () => google.maps.event.removeListener(listener);
  }, [map]);

  const getGeolocation = (): Promise<{ lat: number; lng: number }> => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("Geolocation is not supported by your browser"));
      } else {
        navigator.geolocation.getCurrentPosition(
          (position) => {
            resolve({
              lat: position.coords.latitude,
              lng: position.coords.longitude,
            });
          },
          (err) => {
            reject(err);
          }
        );
      }
    });
  };

  const startDemoMode = () => {
    setIsDemoMode(true);
    setError(null);
    setAiError(null);
    const mockRestaurants: Restaurant[] = [
      {
        id: "demo-1",
        name: "The Data-Driven Cafe",
        rating: 4.8,
        userRatingsTotal: 1200,
        address: "123 Aesthetic St, Foodie City",
        lat: 25.0330,
        lng: 121.5654,
        googleMapsUri: "https://maps.google.com",
        images: ["https://picsum.photos/seed/cafe1/600/400", "https://picsum.photos/seed/cafe2/600/400"],
        reviews: [],
        tags: ["☕ Cafe", "📸 Photo Worthy", "🔥 Popular Nearby"],
        qualityScore: 0.9,
        popularityScore: 0.8,
        proximityScore: 0.9,
        keywordScore: 0.8,
        finalScore: 0.85,
        priceLevel: 2,
        priceRange: '200to500',
        mealModes: ['breakfastBrunch', 'cafeDessert'],
        isValidated: true,
        resultTier: 'bestNearby',
        group: 'nearby',
        distance: 450,
        walkingTime: 6,
        bikeTime: 2,
        driveTime: 1
      },
      {
        id: "demo-2",
        name: "Hidden Gem Ramen",
        rating: 4.6,
        userRatingsTotal: 800,
        address: "456 Slurp Lane, Foodie City",
        lat: 25.0350,
        lng: 121.5680,
        googleMapsUri: "https://maps.google.com",
        images: ["https://picsum.photos/seed/ramen1/600/400"],
        reviews: [],
        tags: ["🥡 Takeaway", "💰 Great Value", "🧑🤝🧑 Community Favorite"],
        qualityScore: 0.8,
        popularityScore: 0.7,
        proximityScore: 0.6,
        keywordScore: 0.7,
        finalScore: 0.72,
        priceLevel: 1,
        priceRange: 'under200',
        mealModes: ['lunch', 'dinner'],
        isValidated: true,
        resultTier: 'bestNearby',
        group: 'nearby',
        distance: 850,
        walkingTime: 11,
        bikeTime: 4,
        driveTime: 2
      },
      {
        id: "demo-3",
        name: "Neon Burger Bar",
        rating: 4.5,
        userRatingsTotal: 500,
        address: "789 Glow Ave, Foodie City",
        lat: 25.0310,
        lng: 121.5620,
        googleMapsUri: "https://maps.google.com",
        images: ["https://picsum.photos/seed/burger1/600/400", "https://picsum.photos/seed/burger2/600/400"],
        reviews: [],
        tags: ["👥 Group Friendly", "👩‍❤️‍👨 Date Spot", "🔥 Popular Nearby"],
        qualityScore: 0.7,
        popularityScore: 0.6,
        proximityScore: 0.8,
        keywordScore: 0.6,
        finalScore: 0.68,
        priceLevel: 2,
        priceRange: '200to500',
        mealModes: ['dinner', 'lateNight'],
        isValidated: true,
        resultTier: 'worthDetour',
        group: 'trending',
        distance: 1200,
        walkingTime: 15,
        bikeTime: 5,
        driveTime: 3
      }
    ];
    setRestaurants(mockRestaurants);
  };

  // Calculate distance in meters
  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371e3; // metres
    const φ1 = lat1 * Math.PI/180;
    const φ2 = lat2 * Math.PI/180;
    const Δφ = (lat2-lat1) * Math.PI/180;
    const Δλ = (lon2-lon1) * Math.PI/180;

    const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) +
              Math.cos(φ1) * Math.cos(φ2) *
              Math.sin(Δλ/2) * Math.sin(Δλ/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));

    return R * c;
  };

  // Helper to process, score, cluster and set restaurants
  const processAndSetRestaurants = (
    rawList: Restaurant[], 
    center: { lat: number; lng: number }, 
    radius: number,
    activeMap: google.maps.Map | null
  ) => {
    // 1. Calculate scores
    const scoredResults = rawList.map(res => {
      const scores = calculateRestaurantScore(res, center, diningMode);
      return {
        ...res,
        ...scores,
      } as Restaurant;
    });

    // 2. Spatial Clustering
    const clusters = clusterRestaurants(scoredResults);
    setClusters(clusters);

    // 3. Assign Tiers based on clusters and distance
    const bestCluster = clusters[0];
    const finalResults = scoredResults.map(res => {
      const isNearby = (res.distance || 0) <= radius;
      const isInBestCluster = res.clusterId === bestCluster?.id;
      const isHighQuality = res.finalScore > 0.55;
      
      // Nearby Picks: Either in the best cluster OR very close with good score
      if (isNearby && (isInBestCluster || isHighQuality || (res.distance || 0) < 500)) {
        res.resultTier = 'bestNearby';
        res.group = 'nearby';
      } else {
        // Everything else that's decent goes to "Worth a Detour"
        res.resultTier = 'worthDetour';
        res.group = 'trending';
      }
      return res;
    });

    // 4. Sort by tier and final score
    finalResults.sort((a, b) => {
      if (a.resultTier === 'bestNearby' && b.resultTier !== 'bestNearby') return -1;
      if (a.resultTier !== 'bestNearby' && b.resultTier === 'bestNearby') return 1;
      return (b.finalScore || 0) - (a.finalScore || 0);
    });

    const final = finalResults.slice(0, 24);
    setRestaurants(final);
    if (activeMap) updateMarkers(final, activeMap);
    return final;
  };

  const updateSearchVisuals = (center: { lat: number; lng: number }, radius: number, activeMap: google.maps.Map | null) => {
    if (!activeMap) return;

    // Remove old visuals
    if (centerMarkerRef.current) centerMarkerRef.current.map = null;
    if (radiusCircleRef.current) radiusCircleRef.current.setMap(null);

    // Add center pin (black minimalist pin)
    const pin = new google.maps.marker.PinElement({
      background: "#000000",
      borderColor: "#ffffff",
      glyphColor: "#ffffff",
      scale: 0.8
    });

    const newCenterMarker = new google.maps.marker.AdvancedMarkerElement({
      position: center,
      map: activeMap,
      title: "Search Center",
      content: pin.element
    });

    // Add radius circle
    const newRadiusCircle = new google.maps.Circle({
      strokeColor: "#000000",
      strokeOpacity: 0.2,
      strokeWeight: 1,
      fillColor: "#000000",
      fillOpacity: 0.05,
      map: activeMap,
      center: center,
      radius: radius,
      clickable: false
    });

    centerMarkerRef.current = newCenterMarker;
    radiusCircleRef.current = newRadiusCircle;
    
    // Also update state if we want to track them (optional, but good for consistency)
    setCenterMarker(newCenterMarker);
    setRadiusCircle(newRadiusCircle);
  };

  const calculateVisibleRadius = (activeMap: google.maps.Map): number => {
    const bounds = activeMap.getBounds();
    if (!bounds) return 800;

    const center = activeMap.getCenter();
    if (!center) return 800;

    const ne = bounds.getNorthEast();
    
    // Calculate distance from center to North edge (same longitude)
    const northEdge = { lat: ne.lat(), lng: center.lng() };
    const verticalRadius = calculateDistance(center.lat(), center.lng(), northEdge.lat, northEdge.lng);
    
    // Calculate distance from center to East edge (same latitude)
    const eastEdge = { lat: center.lat(), lng: ne.lng() };
    const horizontalRadius = calculateDistance(center.lat(), center.lng(), eastEdge.lat, eastEdge.lng);
    
    // Use the smaller of the two to ensure the circle fits within the viewport
    // Apply a 0.8 multiplier to give some breathing room at the edges
    return Math.floor(Math.min(verticalRadius, horizontalRadius) * 0.8);
  };

  const findFood = async (searchType: 'nearMe' | 'thisArea' = 'nearMe', overrideMap?: google.maps.Map) => {
    const activeMap = overrideMap || map;
    if (isDemoMode) {
      setLoading(true);
      setTimeout(() => setLoading(false), 1500);
      return;
    }
    setLoading(true);
    setError(null);
    setAiError(null);
    setRecommendations([]);
    if (searchType === 'thisArea') setIsSearchingArea(true);
    
    try {
      let coords;
      let currentRadius = 800;

      if (searchType === 'nearMe') {
        coords = await getGeolocation();
        setUserCoords(coords);
        if (activeMap) {
          activeMap.setCenter(coords);
          activeMap.setZoom(15);
        }
      } else {
        const center = activeMap?.getCenter();
        if (!center) throw new Error("Could not determine map center");
        coords = center.toJSON();
        
        if (activeMap) {
          currentRadius = calculateVisibleRadius(activeMap);
        }
      }
      
      lastSearchCenter.current = coords;
      setShowSearchArea(false);

      // 1. Check Cache first
      const cacheKey = `${coords.lat.toFixed(3)},${coords.lng.toFixed(3)},${mealMode},${diningMode},${currentRadius}`;
      if (searchCache[cacheKey]) {
        console.log("Using cached results for", cacheKey);
        const cached = searchCache[cacheKey];
        setRestaurants(cached.results);
        updateMarkers(cached.results, activeMap);
        setActiveRadius(cached.radius);
        updateSearchVisuals(coords, cached.radius, activeMap || null);
        setLoading(false);
        setIsSearchingArea(false);
        return;
      }

      // 2. Perform immediate basic search to decouple UI from Gemini
      let basicResults = await performBasicSearch(coords, activeMap, currentRadius);
      
      // For 'nearMe', we still might want the multi-stage expansion if results are sparse
      if (searchType === 'nearMe') {
        let nearbyCandidates = basicResults.filter(r => (r.distance || 0) <= currentRadius);
        
        if (nearbyCandidates.length < 10) {
          currentRadius = 1200;
          basicResults = await performBasicSearch(coords, activeMap, currentRadius);
        }
        
        if (basicResults.filter(r => (r.distance || 0) <= currentRadius).length < 10) {
          currentRadius = 2000;
          basicResults = await performBasicSearch(coords, activeMap, currentRadius);
        }
      }

      setActiveRadius(currentRadius);
      updateSearchVisuals(coords, currentRadius, activeMap || null);

      // Process and show basic results immediately
      processAndSetRestaurants(basicResults, coords, currentRadius, activeMap || null);
      setLoading(false); // Stop main loading spinner, UI is now interactive

      // 3. Trigger Gemini in background for enhancements
      if (process.env.GEMINI_API_KEY) {
        setIsEnhancing(true);
        try {
          const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
          
          const prompt = `
            Find 8-10 real, highly-rated restaurants near lat ${coords.lat}, lng ${coords.lng} (radius: ${currentRadius}m).
            Context: ${mealMode} for ${diningMode}.
            Focus on spots that are "Photo Worthy", "Great Value", or "Community Favorites" based on real reviews.
            
            Return a JSON array of objects with:
            - "name", "rating", "address", "lat", "lng", "cuisine", "description"
            - "priceLevel" (1-4), "avgSpend", "mealModes"
            - "aiSummary" (A short, catchy summary of the "vibe" based on real reviews)
            - "images" (2 placeholder URLs), "contextTags" (2)
            - "googleMapsUri"
            
            NO MARKDOWN. ONLY JSON.
          `;

          const response = await ai.models.generateContent({
            model: "gemini-3-flash-preview",
            contents: prompt,
            config: {
              tools: [{ googleMaps: {} }],
              toolConfig: {
                retrievalConfig: {
                  latLng: { latitude: coords.lat, longitude: coords.lng }
                }
              }
            },
          });

        const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
        const mapsLinks = chunks
          .filter(c => c.maps?.uri)
          .map(c => ({ uri: c.maps!.uri, title: c.maps!.title }));

        const text = response.text || "";
        
        let parsedRestaurants: any[] = [];
        const jsonRegex = /\[\s*{[\s\S]*}\s*\]/;
        const match = text.match(jsonRegex);
        
        if (match) {
          try {
            parsedRestaurants = JSON.parse(match[0]);
          } catch (e) {
            console.error("JSON parse failed, attempting cleanup:", e);
            try {
              const cleaned = match[0].replace(/,\s*([\]}])/g, '$1');
              parsedRestaurants = JSON.parse(cleaned);
            } catch (e2) {
              console.error("Cleanup parse failed:", e2);
            }
          }
        }

        const aiResults: Restaurant[] = parsedRestaurants.map((res, index) => {
          const resName = res.name || res.restaurantName || res.Name || res.title || "Trending Spot";
          const resRating = Number(res.rating || res.Rating) || 4.0;
          const resAddress = res.address || res.Address || res.location || "Address available in Maps";
          const resLat = Number(res.lat || res.latitude) || coords.lat;
          const resLng = Number(res.lng || res.longitude) || coords.lng;
          
          const matchingLink = mapsLinks.find(link => {
            const linkTitle = link.title?.toLowerCase() || "";
            const searchName = resName.toLowerCase();
            return searchName !== "" && (linkTitle.includes(searchName) || searchName.includes(linkTitle));
          });

          let distance = 0;
          let walkingTime = 0;
          let bikeTime = 0;
          let driveTime = 0;
          if (userCoords) {
            distance = calculateDistance(userCoords.lat, userCoords.lng, resLat, resLng);
            walkingTime = Math.round(distance / 80);
            bikeTime = Math.round(distance / 250);
            driveTime = Math.round(distance / 600);
          }

          let priceRange: Restaurant['priceRange'] = 'unknown';
          const spend = Number(res.avgSpend || (res.priceLevel === 1 ? 150 : res.priceLevel === 2 ? 350 : res.priceLevel === 3 ? 750 : res.priceLevel === 4 ? 1200 : 0));
          
          if (spend > 0) {
            if (spend < 200) priceRange = 'under200';
            else if (spend < 500) priceRange = '200to500';
            else if (spend < 1000) priceRange = '500to1000';
            else priceRange = '1000plus';
          }

          const fallbackImages = [
            `https://picsum.photos/seed/${encodeURIComponent(resName)}-1/600/400`,
            `https://picsum.photos/seed/${encodeURIComponent(resName)}-2/600/400`
          ];

          return {
            id: res.id || `${resName}-${resLat}-${resLng}-${index}`,
            name: resName,
            rating: resRating,
            userRatingsTotal: 0, // Will be merged from Google
            address: resAddress,
            lat: resLat,
            lng: resLng,
            description: res.description,
            googleMapsUri: matchingLink?.uri || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(resName + " " + resAddress)}`,
            images: Array.isArray(res.images) && res.images.length > 0 ? res.images : fallbackImages,
            reviews: [],
            tags: Array.isArray(res.contextTags) ? res.contextTags : (resName.toLowerCase().includes('cafe') ? ["☕ Cafe", "💻 Study Friendly"] : ["👥 Group Friendly"]),
            qualityScore: 0,
            popularityScore: 0,
            proximityScore: 0,
            keywordScore: 0,
            finalScore: 0,
            distance,
            walkingTime,
            bikeTime,
            driveTime,
            priceLevel: Number(res.priceLevel) || 2,
            priceRange,
            mealModes: Array.isArray(res.mealModes) ? res.mealModes : [mealMode],
            aiSummary: res.aiSummary,
            isAiVerified: true,
            isValidated: true
          };
        });

        // Merge AI results with basic results
        const merged: Restaurant[] = [...aiResults];
        
        // Add basic results that Gemini missed, or merge data
        basicResults.forEach(basic => {
          const existing = merged.find(m => 
            m.name.toLowerCase() === basic.name.toLowerCase() || 
            (Math.abs(m.lat - basic.lat) < 0.0005 && Math.abs(m.lng - basic.lng) < 0.0005)
          );

          if (existing) {
            // Merge data: prefer Google's precise location and ratings
            existing.lat = basic.lat;
            existing.lng = basic.lng;
            existing.rating = basic.rating;
            existing.userRatingsTotal = basic.userRatingsTotal;
            existing.reviews = basic.reviews;
            existing.tags = [...new Set([...existing.tags, ...basic.tags])];
            existing.isValidated = true;
          } else {
            merged.push(basic);
          }
        });
        
        // Process and show merged results
        const final = processAndSetRestaurants(merged, coords, currentRadius, activeMap || null);
        setSearchCache(p => ({ ...p, [cacheKey]: { results: final, radius: currentRadius } }));

        } catch (aiErr: any) {
          console.error("AI Enhancement failed:", aiErr);
          if (aiErr.message?.includes('429') || aiErr.message?.includes('RESOURCE_EXHAUSTED')) {
            setAiError("AI Quota Exceeded. Standard results are displayed, but social 'vibe' data may be limited. Try again in a few minutes.");
          } else {
            setAiError("AI Enhancement partially unavailable. Showing standard results.");
          }
        } finally {
          setIsEnhancing(false);
        }
      }
    } catch (err: any) {
      console.error("Search error:", err);
      if (!aiError) {
        setError(err.message || "An error occurred.");
      }
    } finally {
      setLoading(false);
      setIsSearchingArea(false);
    }
  };

  const calculateRestaurantScore = (res: Restaurant, center: { lat: number, lng: number }, transportMode: DiningMode = 'Solo') => {
    // 1. Rating Score (normalized 0-1)
    const ratingScore = Math.max(0, (res.rating - 3) / 2); // 3-5 range

    // 2. Popularity Score (Log of review count)
    const popularityScore = Math.min(1, Math.log10(1 + res.userRatingsTotal) / 4); // log10(10000) = 4

    // 3. Proximity Score (Exponential decay)
    const distanceMeters = res.distance || calculateDistance(center.lat, center.lng, res.lat, res.lng);
    let tau = 600; // default walk
    if (transportMode === 'Group') tau = 2000;
    if (transportMode === 'Date') tau = 1200;
    const proximityScore = Math.exp(-Math.pow(distanceMeters / tau, 1.2));

    // 4. Keyword Score (based on tag density)
    const keywordScore = Math.min(1, res.tags.length / 4);

    // 5. Composite Score: 0.35 * rating + 0.25 * log(review_count) + 0.25 * proximity + 0.15 * keyword
    const finalScore = 
      0.35 * ratingScore +
      0.25 * popularityScore +
      0.25 * proximityScore +
      0.15 * keywordScore;

    return {
      qualityScore: ratingScore,
      popularityScore,
      proximityScore,
      keywordScore,
      finalScore,
      distance: distanceMeters
    };
  };

  const analyzeReviews = (reviews: ReviewSnippet[]) => {
    const tags: string[] = [];
    const text = reviews.map(r => r.text.toLowerCase()).join(' ');

    const keywordMap = [
      { tag: "📸 Photo Worthy", keywords: ["photo", "beautiful", "aesthetic", "instagram", "decor", "view", "pretty"] },
      { tag: "💰 Great Value", keywords: ["cheap", "value", "affordable", "deal", "budget", "worth it"] },
      { tag: "🔥 Popular Nearby", keywords: ["queue", "crowded", "popular", "busy", "wait", "packed"] },
      { tag: "🧑🤝🧑 Community Favorite", keywords: ["recommend", "must try", "favorite", "best", "amazing", "love"] },
      { tag: "🆕 Trending Recently", keywords: ["new", "recently", "just opened", "latest"] }
    ];

    keywordMap.forEach(item => {
      if (item.keywords.some(k => text.includes(k))) {
        tags.push(item.tag);
      }
    });

    return tags.slice(0, 3);
  };

  const performBasicSearch = async (coords: { lat: number; lng: number }, activeMap?: google.maps.Map, radius: number = 2000): Promise<Restaurant[]> => {
    if (!activeMap) return [];
    
    const service = new google.maps.places.PlacesService(activeMap);
    
    const request: google.maps.places.PlaceSearchRequest = {
      location: coords,
      radius: radius,
      type: mealMode === 'cafeDessert' ? 'cafe' : 'restaurant',
    };

    return new Promise<Restaurant[]>((resolve) => {
      service.nearbySearch(request, async (results, status) => {
        if (status === google.maps.places.PlacesServiceStatus.OK && results) {
          const limitedResults = results.slice(0, 20);
          
          // Fetch details (reviews) for each place in parallel
          const detailedResults = await Promise.all(limitedResults.map(async (res) => {
            return new Promise<Restaurant>((innerResolve) => {
              service.getDetails({
                placeId: res.place_id!,
                fields: ['name', 'rating', 'user_ratings_total', 'vicinity', 'geometry', 'photos', 'reviews', 'price_level', 'url']
              }, (details, detailStatus) => {
                const resLat = res.geometry?.location?.lat() || coords.lat;
                const resLng = res.geometry?.location?.lng() || coords.lng;
                const distance = userCoords ? calculateDistance(userCoords.lat, userCoords.lng, resLat, resLng) : 0;
                
                const reviews: ReviewSnippet[] = (details?.reviews || []).map(rev => ({
                  text: rev.text || "",
                  author: rev.author_name || "Anonymous",
                  rating: rev.rating || 5,
                  relativeTime: rev.relative_time_description || "recently"
                }));

                const tags = analyzeReviews(reviews);
                if (details?.user_ratings_total && details.user_ratings_total > 100 && details.rating && details.rating > 4.2) {
                  tags.unshift("🔥 Popular Nearby");
                }

                const priceLevel = details?.price_level || 2;
                const priceRange: Restaurant['priceRange'] = 
                  priceLevel === 1 ? 'under200' : 
                  priceLevel === 2 ? '200to500' : 
                  priceLevel === 3 ? '500to1000' : '1000plus';

                const images = details?.photos?.map(p => p.getUrl({ maxWidth: 800, maxHeight: 600 })) || [];

                innerResolve({
                  id: res.place_id!,
                  name: details?.name || res.name || "Restaurant",
                  rating: details?.rating || res.rating || 4.0,
                  userRatingsTotal: details?.user_ratings_total || res.user_ratings_total || 0,
                  address: details?.vicinity || res.vicinity || "Address available in Maps",
                  lat: resLat,
                  lng: resLng,
                  googleMapsUri: details?.url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(res.name || "")}&query_place_id=${res.place_id}`,
                  images: images,
                  reviews: reviews,
                  tags: Array.from(new Set(tags)),
                  qualityScore: 0,
                  popularityScore: 0,
                  proximityScore: 0,
                  keywordScore: 0,
                  finalScore: 0,
                  distance,
                  walkingTime: Math.round(distance / 80),
                  bikeTime: Math.round(distance / 250),
                  driveTime: Math.round(distance / 400),
                  priceLevel,
                  priceRange,
                  mealModes: [mealMode],
                  isValidated: true,
                  isAiVerified: false
                });
              });
            });
          }));

          resolve(detailedResults);
        } else {
          resolve([]);
        }
      });
    });
  };

  const clusterRestaurants = (restaurants: Restaurant[]): Cluster[] => {
    const threshold = 300; // meters
    const clusters: Cluster[] = [];

    restaurants.forEach(res => {
      let foundCluster = false;
      for (const cluster of clusters) {
        const dist = calculateDistance(res.lat, res.lng, cluster.center.lat, cluster.center.lng);
        if (dist < threshold) {
          cluster.restaurants.push(res);
          // Update center (simple average)
          cluster.center.lat = (cluster.center.lat * (cluster.restaurants.length - 1) + res.lat) / cluster.restaurants.length;
          cluster.center.lng = (cluster.center.lng * (cluster.restaurants.length - 1) + res.lng) / cluster.restaurants.length;
          foundCluster = true;
          break;
        }
      }

      if (!foundCluster) {
        clusters.push({
          id: `cluster-${clusters.length}`,
          center: { lat: res.lat, lng: res.lng },
          restaurants: [res],
          size: 1,
          avgFinalScore: 0,
          bestScore: 0
        });
      }
    });

    // Compute cluster stats
    clusters.forEach(cluster => {
      cluster.size = cluster.restaurants.length;
      cluster.avgFinalScore = cluster.restaurants.reduce((acc, r) => acc + r.finalScore, 0) / cluster.size;
      cluster.bestScore = Math.max(...cluster.restaurants.map(r => r.finalScore));
      cluster.restaurants.forEach(r => r.clusterId = cluster.id);
    });

    return clusters.sort((a, b) => b.avgFinalScore - a.avgFinalScore);
  };

  // Filtered restaurants
  const filteredRestaurants = restaurants.filter(res => {
    const matchesPrice = priceFilter === 'all' || res.priceRange === priceFilter;
    const matchesMeal = res.mealModes.includes(mealMode);
    return matchesPrice && matchesMeal;
  });

  const nearbyPicks = filteredRestaurants.filter(r => r.resultTier === 'bestNearby');
  const trendingFurther = filteredRestaurants.filter(r => r.resultTier === 'worthDetour');

  useEffect(() => {
    if (map && restaurants.length > 0) {
      updateMarkers(filteredRestaurants);
    }
  }, [priceFilter, mealMode, restaurants]);

  const helpMeDecide = async () => {
    if (filteredRestaurants.length === 0) return;
    setAiSummary(null);
    
    // Pick top 3 based on final score
    const sorted = [...filteredRestaurants].sort((a, b) => 
      (b.finalScore || 0) - (a.finalScore || 0)
    );
    
    const top3 = sorted.slice(0, 3);
    setRecommendations(top3);
    
    // Highlight on map
    if (map) {
      const bounds = new google.maps.LatLngBounds();
      top3.forEach(r => bounds.extend({ lat: r.lat, lng: r.lng }));
      map.fitBounds(bounds);
    }

    // Optional AI Reasoning
    if (!aiError && !isDemoMode) {
      try {
        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
        const prompt = `You are a local food and social media expert. Based on these 3 restaurants: ${top3.map(r => r.name).join(', ')}, give a 1-sentence catchy summary of why these are the most "Photo Worthy" and best choices for a ${mealMode} meal in a ${diningMode} setting. Focus on the vibe and photogenic qualities. Keep it under 100 characters.`;
        const response = await ai.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: prompt,
        });
        setAiSummary(response.text);
      } catch (e) {
        console.error("AI reasoning failed:", e);
      }
    }
  };

  const updateMarkers = (results: Restaurant[], activeMap?: google.maps.Map) => {
    const currentMap = activeMap || map;
    if (!currentMap) return;

    markers.forEach(m => m.map = null);
    
    const newMarkers = results.map(res => {
      const pinBackground = new google.maps.marker.PinElement({
        background: "#f43f5e",
        borderColor: "#ffffff",
        glyphColor: "#ffffff",
        scale: 1.1
      });

      const marker = new google.maps.marker.AdvancedMarkerElement({
        position: { lat: res.lat, lng: res.lng },
        map: currentMap,
        title: res.name,
        content: pinBackground.element
      });

      const infoWindow = new google.maps.InfoWindow({
        content: `
          <div style="padding: 12px; font-family: sans-serif; min-width: 200px;">
            <h3 style="margin: 0 0 4px 0; font-weight: 700; font-size: 16px;">${res.name}</h3>
            <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px;">
              <span style="color: #eab308; font-weight: 600;">★ ${res.rating}</span>
              <span style="color: #666; font-size: 12px;">${res.walkingTime ? `🚶 ${res.walkingTime} min` : ''}</span>
            </div>
            <p style="margin: 0 0 12px 0; font-size: 13px; color: #444; line-height: 1.4;">${res.address}</p>
            <div style="display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px;">
              ${res.tags.slice(0, 3).map(t => `<span style="font-size: 11px; background: #fff1f2; padding: 4px 8px; border-radius: 6px; color: #e11d48; font-weight: 600;">${t}</span>`).join('')}
            </div>
            <a href="${res.googleMapsUri}" target="_blank" style="display: block; text-align: center; background: #111; color: #fff; padding: 8px; border-radius: 8px; text-decoration: none; font-size: 13px; font-weight: 600;">View Details</a>
          </div>
        `
      });

      marker.addListener("gmp-click", () => {
        setSelectedId(res.id);
        // If this info window is already open, close it (second touch)
        if (activeInfoWindowRef.current === infoWindow) {
          infoWindow.close();
          activeInfoWindowRef.current = null;
          if (infoWindowTimerRef.current) {
            clearTimeout(infoWindowTimerRef.current);
            infoWindowTimerRef.current = null;
          }
          return;
        }

        // Close any other open info window
        if (activeInfoWindowRef.current) {
          activeInfoWindowRef.current.close();
          if (infoWindowTimerRef.current) {
            clearTimeout(infoWindowTimerRef.current);
          }
        }

        // Open the new one
        infoWindow.open(currentMap, marker);
        activeInfoWindowRef.current = infoWindow;

        // Set 10s auto-close timer
        infoWindowTimerRef.current = setTimeout(() => {
          infoWindow.close();
          if (activeInfoWindowRef.current === infoWindow) {
            activeInfoWindowRef.current = null;
          }
        }, 10000);
      });

      infoWindow.addListener('closeclick', () => {
        if (activeInfoWindowRef.current === infoWindow) {
          activeInfoWindowRef.current = null;
        }
        if (infoWindowTimerRef.current) {
          clearTimeout(infoWindowTimerRef.current);
          infoWindowTimerRef.current = null;
        }
      });

      return marker;
    });

    setMarkers(newMarkers);
  };

  return (
    <div className="min-h-screen bg-[#fafafa] text-[#1a1a1a] font-sans">
      {/* AI Error Banner */}
      <AnimatePresence>
        {aiError && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="bg-amber-50 border-b border-amber-200 overflow-hidden"
          >
            <div className="max-w-7xl mx-auto px-6 py-1.5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-amber-800 text-[10px] font-medium">
                <Zap size={12} className="text-amber-500" />
                {aiError}
              </div>
              <button 
                onClick={() => setAiError(null)}
                className="text-amber-400 hover:text-amber-600 transition-colors"
              >
                <Search size={12} className="rotate-45" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/90 backdrop-blur-xl border-b border-black/5 px-6 py-2 shadow-sm">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 shrink-0">
            <div className="w-8 h-8 bg-gradient-to-br from-rose-500 to-pink-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-rose-500/20">
              <TrendingUp size={20} />
            </div>
            <div className="hidden sm:block">
              <h1 className="text-lg font-black tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-neutral-900 to-neutral-600">FoodPulse</h1>
            </div>
          </div>

          <div className="flex-1 max-w-xl relative">
            <div className="relative group">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 group-focus-within:text-rose-500 transition-colors" size={16} />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Search location..."
                className="w-full pl-10 pr-4 py-2 bg-neutral-100 border-none rounded-xl text-xs font-medium focus:ring-2 focus:ring-rose-500/20 focus:bg-white transition-all outline-none"
              />
            </div>
          </div>
          
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => findFood('nearMe')}
              disabled={loading}
              className={cn(
                "flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-bold text-xs transition-all duration-300",
                "bg-black text-white hover:bg-neutral-800 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-black/10",
                loading && !isSearchingArea && "animate-pulse"
              )}
            >
              {loading && !isSearchingArea ? (
                <Loader2 className="animate-spin" size={14} />
              ) : (
                <Navigation size={14} />
              )}
              <span className="hidden md:inline">{loading && !isSearchingArea ? "Analyzing..." : "Near Me"}</span>
              <span className="md:hidden">{loading && !isSearchingArea ? "" : "Near Me"}</span>
            </button>
          </div>
        </div>
        
        {/* Background Enhancement Indicator */}
        <AnimatePresence>
          {isEnhancing && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              <div className="flex items-center justify-center gap-2 py-1.5">
                <div className="flex gap-1">
                  <motion.div 
                    animate={{ scale: [1, 1.5, 1] }} 
                    transition={{ repeat: Infinity, duration: 1 }}
                    className="w-1 h-1 bg-rose-500 rounded-full" 
                  />
                  <motion.div 
                    animate={{ scale: [1, 1.5, 1] }} 
                    transition={{ repeat: Infinity, duration: 1, delay: 0.2 }}
                    className="w-1 h-1 bg-rose-500 rounded-full" 
                  />
                  <motion.div 
                    animate={{ scale: [1, 1.5, 1] }} 
                    transition={{ repeat: Infinity, duration: 1, delay: 0.4 }}
                    className="w-1 h-1 bg-rose-500 rounded-full" 
                  />
                </div>
                <span className="text-[9px] font-black text-rose-600 uppercase tracking-[0.2em]">Social Vibe Sync</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <main className="max-w-7xl mx-auto p-4 space-y-6">
        {/* Controls Section */}
        <section className="flex flex-col gap-6">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex flex-wrap items-center gap-2 p-1.5 bg-neutral-100 rounded-2xl w-full md:w-auto">
              {(['Solo', 'Date', 'Group', 'Budget'] as DiningMode[]).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setDiningMode(mode)}
                  className={cn(
                    "px-6 py-2.5 rounded-xl text-sm font-bold transition-all",
                    diningMode === mode 
                      ? "bg-white text-black shadow-md" 
                      : "text-neutral-500 hover:text-neutral-800"
                  )}
                >
                  {mode}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-4 w-full md:w-auto">
              <button
                onClick={helpMeDecide}
                disabled={filteredRestaurants.length === 0}
                className="flex-1 md:flex-none px-8 py-3 bg-gradient-to-r from-rose-500 to-pink-600 text-white rounded-2xl font-bold shadow-lg shadow-rose-500/20 hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50"
              >
                Help Me Decide
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Meal Mode Selector */}
            <div className="space-y-3">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-[0.2em] ml-2">Meal Type</label>
              <div className="flex flex-wrap gap-2 p-1.5 bg-neutral-100 rounded-2xl">
                {[
                  { id: 'breakfastBrunch', label: 'Breakfast' },
                  { id: 'lunch', label: 'Lunch' },
                  { id: 'dinner', label: 'Dinner' },
                  { id: 'cafeDessert', label: 'Cafe' },
                  { id: 'lateNight', label: 'Late Night' }
                ].map((mode) => (
                  <button
                    key={mode.id}
                    onClick={() => setMealMode(mode.id as MealMode)}
                    className={cn(
                      "flex-1 px-4 py-2.5 rounded-xl text-xs font-bold transition-all",
                      mealMode === mode.id 
                        ? "bg-white text-black shadow-md" 
                        : "text-neutral-500 hover:text-neutral-800"
                    )}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Price Filter */}
            <div className="space-y-3">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-[0.2em] ml-2">Price Range (NTD)</label>
              <div className="flex flex-wrap gap-2 p-1.5 bg-neutral-100 rounded-2xl">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'under200', label: '< 200' },
                  { id: '200to500', label: '200-500' },
                  { id: '500to1000', label: '500-1k' },
                  { id: '1000plus', label: '1k+' }
                ].map((range) => (
                  <button
                    key={range.id}
                    onClick={() => setPriceFilter(range.id as PriceRange)}
                    className={cn(
                      "flex-1 px-4 py-2.5 rounded-xl text-xs font-bold transition-all",
                      priceFilter === range.id 
                        ? "bg-white text-black shadow-md" 
                        : "text-neutral-500 hover:text-neutral-800"
                    )}
                  >
                    {range.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Map Section */}
        <section className="relative group">
          <div 
            ref={mapRef} 
            className={cn(
              "w-full h-[500px] md:h-[600px] rounded-[2.5rem] overflow-hidden border border-black/5 shadow-2xl bg-neutral-100 transition-all duration-500",
              isDemoMode && "bg-[url('https://picsum.photos/seed/map/1200/600?blur=2')] bg-cover bg-center"
            )}
            id="map"
          >
            {isDemoMode && (
              <div className="absolute inset-0 bg-black/20 backdrop-blur-[1px] flex items-center justify-center">
                <div className="bg-white/90 backdrop-blur-md px-6 py-3 rounded-2xl shadow-2xl border border-white/20 flex items-center gap-3">
                  <div className="w-3 h-3 bg-amber-500 rounded-full animate-pulse" />
                  <span className="font-bold text-sm tracking-tight text-neutral-800">Demo Mode Active: Using Mock Data</span>
                </div>
              </div>
            )}
          </div>

            <AnimatePresence>
            {recommendations.length > 0 && (
              <motion.div 
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="absolute right-6 top-6 bottom-6 w-80 z-30 hidden lg:flex flex-col gap-4 overflow-y-auto pr-2"
              >
                <div className="bg-white/90 backdrop-blur-xl p-6 rounded-[2rem] shadow-2xl border border-white/20">
                  <div className="flex items-center justify-between mb-6">
                    <div>
                      <h3 className="font-black text-lg">Top Picks</h3>
                      <p className="text-[10px] text-neutral-500 font-bold uppercase tracking-wider">AI Curated for You</p>
                    </div>
                    <button 
                      onClick={() => {
                        setRecommendations([]);
                        setAiSummary(null);
                      }}
                      className="text-neutral-400 hover:text-black"
                    >
                      <Search size={18} className="rotate-45" />
                    </button>
                  </div>

                  {aiSummary && (
                    <motion.div 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="mb-6 p-4 bg-rose-50 rounded-2xl border border-rose-100"
                    >
                      <div className="flex gap-2">
                        <Zap size={14} className="text-rose-500 shrink-0 mt-0.5" />
                        <p className="text-[11px] text-rose-900 font-medium italic leading-relaxed">
                          "{aiSummary}"
                        </p>
                      </div>
                    </motion.div>
                  )}

                  <div className="space-y-4">
                    {recommendations.map((res, i) => (
                      <div key={res.id} className="p-4 bg-neutral-50 rounded-2xl border border-black/5 flex gap-4">
                        <RestaurantImage restaurant={res} className="w-20 h-20 rounded-xl shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="w-5 h-5 bg-rose-500 text-white rounded-full flex items-center justify-center text-[9px] font-bold shrink-0">{i+1}</span>
                            <h4 className="font-bold text-sm truncate">{res.name}</h4>
                          </div>
                          <div className="flex flex-col gap-1 text-[10px] font-bold text-neutral-500">
                            <div className="flex justify-between">
                              <span>★ {res.rating}</span>
                              <span className="text-rose-500">
                                {res.priceRange === 'under200' ? '< 200' : res.priceRange === '200to500' ? '200-500' : res.priceRange === '500to1000' ? '500-1k' : '1k+'} NTD
                              </span>
                            </div>
                            <div className="flex justify-between text-neutral-400">
                              <span>🚶 {res.walkingTime}m</span>
                              <span>🚲 {res.bikeTime}m</span>
                              <span>🚗 {res.driveTime}m</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <button 
                    onClick={() => setRecommendations([])}
                    className="w-full mt-6 py-3 bg-black text-white rounded-xl font-bold text-xs uppercase tracking-widest"
                  >
                    Close Panel
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Floating Search Area Button */}
          <AnimatePresence>
            {showSearchArea && (
              <motion.div 
                initial={{ opacity: 0, y: 20, x: '-50%' }}
                animate={{ opacity: 1, y: 0, x: '-50%' }}
                exit={{ opacity: 0, y: 20, x: '-50%' }}
                className="absolute top-6 left-1/2 z-20"
              >
                <button
                  onClick={() => findFood('thisArea')}
                  disabled={loading}
                  className="flex items-center gap-2 px-6 py-3 bg-white text-black rounded-full font-bold shadow-2xl border border-black/5 hover:bg-neutral-50 transition-all group"
                >
                  {loading && isSearchingArea ? (
                    <Loader2 className="animate-spin" size={18} />
                  ) : (
                    <Search size={18} className="group-hover:scale-110 transition-transform" />
                  )}
                  {loading && isSearchingArea ? "Searching Area..." : "Search this area"}
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {!map && !error && !isDemoMode && (
            <div className="absolute inset-0 flex items-center justify-center bg-neutral-50 rounded-3xl">
              <div className="text-center space-y-2">
                <Loader2 className="animate-spin mx-auto text-neutral-400" size={32} />
                <p className="text-sm text-neutral-500">Initializing Map...</p>
              </div>
            </div>
          )}
          {error && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/95 backdrop-blur-md rounded-3xl p-8">
              <div className="max-w-md text-center space-y-6">
                <div className="w-16 h-16 bg-rose-100 text-rose-600 rounded-2xl flex items-center justify-center mx-auto">
                  <MapPin size={32} />
                </div>
                <div className="space-y-2">
                  <h3 className="text-xl font-bold text-neutral-900">Map Error</h3>
                  <p className="text-sm text-neutral-500 leading-relaxed">
                    {error}
                  </p>
                </div>
                <button 
                  onClick={startDemoMode}
                  className="w-full py-3 bg-black text-white rounded-2xl font-bold hover:bg-neutral-800 transition-all"
                >
                  Continue with Demo Mode
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Results Section */}
        <section className="space-y-12">
          {/* Group 1: Best Nearby Picks */}
          <div className="space-y-6">
            <div className="flex items-center justify-between border-b border-black/5 pb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-rose-500 rounded-lg flex items-center justify-center text-white">
                  <Utensils size={18} />
                </div>
                <div>
                  <h2 className="text-2xl font-bold tracking-tight">Best Nearby Picks</h2>
                  <p className="text-xs text-neutral-500 font-medium">Top clusters within {activeRadius}m</p>
                </div>
              </div>
              {nearbyPicks.length > 0 && (
                <span className="text-sm font-medium text-neutral-500 bg-neutral-100 px-3 py-1 rounded-full">
                  {nearbyPicks.length} Found
                </span>
              )}
            </div>

            {nearbyPicks.length === 0 && !loading && (
              <div className="py-12 text-center bg-neutral-50 rounded-[2rem] border border-dashed border-neutral-200">
                <p className="text-sm text-neutral-400 italic">No top-rated spots found within {activeRadius}m. Try expanding your search.</p>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              <AnimatePresence mode="popLayout">
                {nearbyPicks.map((res: Restaurant, idx: number) => (
                  <RestaurantCard 
                    key={res.id} 
                    res={res} 
                    idx={idx} 
                    isSelected={selectedId === res.id}
                    onClick={() => {
                      setSelectedId(res.id);
                      if (map) {
                        map.panTo({ lat: res.lat, lng: res.lng });
                        map.setZoom(17);
                      }
                    }}
                  />
                ))}
              </AnimatePresence>
            </div>
          </div>

          {/* Group 2: Trending but Further */}
          {trendingFurther.length > 0 && (
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-black/5 pb-4">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 bg-amber-500 rounded-lg flex items-center justify-center text-white">
                    <Zap size={18} />
                  </div>
                  <div>
                    <h2 className="text-2xl font-bold tracking-tight">Worth a Detour</h2>
                    <p className="text-xs text-neutral-500 font-medium">High quality or social buzz outside your core area</p>
                  </div>
                </div>
                <span className="text-sm font-medium text-neutral-500 bg-neutral-100 px-3 py-1 rounded-full">
                  {trendingFurther.length} Found
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                <AnimatePresence mode="popLayout">
                  {trendingFurther.map((res: Restaurant, idx: number) => (
                    <RestaurantCard 
                      key={res.id} 
                      res={res} 
                      idx={idx + nearbyPicks.length} 
                      isSelected={selectedId === res.id}
                      onClick={() => {
                        setSelectedId(res.id);
                        if (map) {
                          map.panTo({ lat: res.lat, lng: res.lng });
                          map.setZoom(17);
                        }
                      }}
                    />
                  ))}
                </AnimatePresence>
              </div>
            </div>
          )}

          {filteredRestaurants.length === 0 && !loading && (
            <div className="py-20 text-center space-y-4">
              <div className="w-20 h-20 bg-neutral-100 rounded-full flex items-center justify-center mx-auto text-neutral-400">
                <Search size={32} />
              </div>
              <div className="max-w-xs mx-auto">
                <h3 className="text-lg font-semibold">No matches found</h3>
                <p className="text-sm text-neutral-500">Try adjusting your filters or search a different area to find trending spots.</p>
              </div>
            </div>
          )}
        </section>
      </main>

      {/* Footer */}
      <footer className="max-w-7xl mx-auto p-6 border-t border-black/5 mt-12">
        <div className="flex flex-col md:flex-row justify-between items-center gap-4 text-neutral-400 text-xs font-medium uppercase tracking-widest">
          <p>© 2026 FoodPulse Discovery Map</p>
          <div className="flex gap-6">
            <a href="#" className="hover:text-black transition-colors">Privacy</a>
            <a href="#" className="hover:text-black transition-colors">Terms</a>
            <a href="#" className="hover:text-black transition-colors">Contact</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
