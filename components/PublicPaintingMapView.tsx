import React, { useState, useMemo, useEffect, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap, useMapEvents, Polyline, CircleMarker, Circle } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, Phone, Navigation, ChevronUp, ChevronDown, List, CheckCircle2, X, Layers, Map as MapIcon, LocateFixed, Filter, Check, Search } from 'lucide-react';

export interface PublicMapCustomer {
    id: string;
    n: string; // name
    p: string; // phone
    a: string; // address
    d?: string; // district
    m?: string; // painter note
    lat: number;
    lng: number;
    isDone?: boolean;
}

export interface DisplayCustomer extends PublicMapCustomer {
    displayLat: number;
    displayLng: number;
    clusterSize: number;
    clusterIndex: number;
}

export interface PublicPaintingMapViewProps {
    initialCustomers?: PublicMapCustomer[];
    onClose?: () => void;
    onToggleTaskDone?: (customerId: string, isDone: boolean) => void;
}

// Custom Marker Icon with Permanent Name & Phone Badge + Active/Done Styling
const createCustomMarkerIcon = (
    stopNumber: number,
    title: string,
    phone?: string,
    isDone?: boolean,
    isFocused?: boolean
) => {
    const safeTitle = (title || 'Müşteri').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const safePhone = phone ? phone.replace(/</g, '&lt;') : '';

    const bgGradient = isDone
        ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)'
        : isFocused
            ? 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)'
            : 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)';

    const stemColor = isDone ? '#059669' : (isFocused ? '#1d4ed8' : '#2563eb');
    const dotColor = isDone ? '#047857' : (isFocused ? '#b45309' : '#c2410c');

    const focusStyles = isFocused
        ? 'box-shadow: 0 0 0 3px #fef08a, 0 6px 20px rgba(0,0,0,0.5); transform: scale(1.06);'
        : 'box-shadow: 0 4px 14px rgba(0,0,0,0.35);';

    return L.divIcon({
        className: 'custom-paint-pin',
        html: `
            <div style="position: relative; transform: translate(-50%, -100%); pointer-events: auto; display: flex; flex-direction: column; align-items: center; cursor: pointer; transition: transform 0.2s ease;">
                <div style="background: ${bgGradient}; color: white; padding: 4px 10px; border-radius: 12px; font-weight: 800; font-size: 11.5px; white-space: nowrap; ${focusStyles} border: 2px solid #ffffff; display: flex; align-items: center; gap: 5px; font-family: system-ui, -apple-system, sans-serif;">
                    <span style="background: white; color: ${stemColor}; border-radius: 50%; width: 18px; height: 18px; display: inline-flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 900; shrink: 0;">${isDone ? '✓' : stopNumber}</span>
                    <span style="letter-spacing: -0.2px;">${safeTitle}</span>
                    ${safePhone ? `<span style="opacity: 0.9; font-weight: 600; font-size: 10px; background: rgba(0,0,0,0.25); padding: 1px 5px; border-radius: 6px;">📞 ${safePhone}</span>` : ''}
                </div>
                <div style="width: 0; height: 0; border-left: 7px solid transparent; border-right: 7px solid transparent; border-top: 9px solid ${stemColor}; margin-top: -1px;"></div>
                <div style="width: 8px; height: 8px; background: ${dotColor}; border: 1.5px solid white; border-radius: 50%; margin-top: -3px; box-shadow: 0 2px 4px rgba(0,0,0,0.25);"></div>
            </div>
        `,
        iconSize: [0, 0],
        iconAnchor: [0, 0]
    });
};

// Live User GPS Blue Dot Icon
const createUserLocationIcon = () => {
    return L.divIcon({
        className: 'user-gps-marker',
        html: `
            <div style="position: relative; width: 28px; height: 28px; transform: translate(-50%, -50%); display: flex; align-items: center; justify-content: center;">
                <span style="position: absolute; inset: 0; border-radius: 50%; background: rgba(37, 99, 235, 0.35); animation: gpsPulse 1.8s infinite ease-out;"></span>
                <span style="position: relative; width: 14px; height: 14px; border-radius: 50%; background: #2563eb; border: 3px solid #ffffff; box-shadow: 0 2px 8px rgba(0,0,0,0.45);"></span>
            </div>
        `,
        iconSize: [0, 0],
        iconAnchor: [0, 0]
    });
};

// Component to auto-fit bounds, handle district filter zoom, focus flyTo, and live GPS follow
const MapController: React.FC<{
    customers: DisplayCustomer[];
    focusedCustomer: PublicMapCustomer | null;
    markerRefs: React.MutableRefObject<Record<string, L.Marker | null>>;
    selectedDistrict: string;
    userLocation: { lat: number; lng: number; accuracy?: number } | null;
    followUser: boolean;
    onUserDrag: () => void;
    centerOnUserTrigger: number;
}> = ({ customers, focusedCustomer, markerRefs, selectedDistrict, userLocation, followUser, onUserDrag, centerOnUserTrigger }) => {
    const map = useMap();
    const hasFittedRef = useRef<boolean>(false);
    const prevDistrictRef = useRef<string>(selectedDistrict);
    const prevFocusedIdRef = useRef<string | null>(null);
    const prevCenterTriggerRef = useRef<number>(centerOnUserTrigger);

    useMapEvents({
        dragstart() {
            onUserDrag();
        }
    });

    // Initial bounds fit OR re-fit when district filter changes
    useEffect(() => {
        if (customers.length === 0) return;
        const districtChanged = prevDistrictRef.current !== selectedDistrict;
        if (!hasFittedRef.current || districtChanged) {
            hasFittedRef.current = true;
            prevDistrictRef.current = selectedDistrict;
            if (customers.length === 1) {
                map.setView([customers[0].displayLat, customers[0].displayLng], 16, { animate: districtChanged });
            } else {
                const bounds = L.latLngBounds(customers.map(c => [c.displayLat, c.displayLng]));
                map.fitBounds(bounds, { padding: [60, 60], maxZoom: 16, animate: districtChanged });
            }
        }
    }, [customers, selectedDistrict, map]);

    // Explicitly fly to user when "Konumum" button is clicked
    useEffect(() => {
        if (centerOnUserTrigger === prevCenterTriggerRef.current) return;
        prevCenterTriggerRef.current = centerOnUserTrigger;
        if (userLocation) {
            const targetZoom = Math.max(map.getZoom(), 16);
            map.flyTo([userLocation.lat, userLocation.lng], targetZoom, { duration: 0.7 });
        }
    }, [centerOnUserTrigger, userLocation, map]);

    // Smoothly follow user GPS updates when followUser is enabled
    useEffect(() => {
        if (followUser && userLocation) {
            map.panTo([userLocation.lat, userLocation.lng], { animate: true, duration: 0.5 });
        }
    }, [followUser, userLocation?.lat, userLocation?.lng, map]);

    // Handle focused customer flyTo & popup open
    useEffect(() => {
        if (!focusedCustomer) {
            prevFocusedIdRef.current = null;
            return;
        }

        if (prevFocusedIdRef.current === focusedCustomer.id) {
            return;
        }
        prevFocusedIdRef.current = focusedCustomer.id;

        const display = customers.find(c => c.id === focusedCustomer.id);
        const targetLat = display ? display.displayLat : focusedCustomer.lat;
        const targetLng = display ? display.displayLng : focusedCustomer.lng;

        map.flyTo([targetLat, targetLng], 17, { duration: 0.8 });

        const timer = setTimeout(() => {
            const marker = markerRefs.current[focusedCustomer.id];
            if (marker && !marker.isPopupOpen()) {
                marker.openPopup();
            }
        }, 850);

        return () => clearTimeout(timer);
    }, [focusedCustomer?.id, map, customers, markerRefs]);

    return null;
};

export const PublicPaintingMapView: React.FC<PublicPaintingMapViewProps> = ({ initialCustomers, onClose, onToggleTaskDone }) => {
    const [customers, setCustomers] = useState<PublicMapCustomer[]>(initialCustomers || []);
    const [focusedCustomer, setFocusedCustomer] = useState<PublicMapCustomer | null>(null);
    const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(true);
    const [mapType, setMapType] = useState<'streets' | 'hybrid'>('hybrid');
    const [selectedDistrict, setSelectedDistrict] = useState<string>('');
    const [isDistrictMenuOpen, setIsDistrictMenuOpen] = useState<boolean>(false);
    const [districtSearch, setDistrictSearch] = useState<string>('');
    const districtMenuRef = useRef<HTMLDivElement | null>(null);
    const [userLocation, setUserLocation] = useState<{ lat: number; lng: number; accuracy?: number } | null>(null);
    const [followUser, setFollowUser] = useState<boolean>(false);
    const [gpsError, setGpsError] = useState<string | null>(null);
    const [centerOnUserTrigger, setCenterOnUserTrigger] = useState<number>(0);
    const markerRefs = useRef<Record<string, L.Marker | null>>({});

    // Close district dropdown when clicking outside or pressing Escape
    useEffect(() => {
        if (!isDistrictMenuOpen) return;
        const handleClickOutside = (e: MouseEvent) => {
            if (districtMenuRef.current && !districtMenuRef.current.contains(e.target as Node)) {
                setIsDistrictMenuOpen(false);
            }
        };
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setIsDistrictMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isDistrictMenuOpen]);

    // Watch user's live GPS location continuously
    useEffect(() => {
        if (typeof navigator === 'undefined' || !navigator.geolocation) {
            setGpsError('Tarayıcı konum özelliğini desteklemiyor.');
            return;
        }

        const watchId = navigator.geolocation.watchPosition(
            (pos) => {
                setUserLocation({
                    lat: pos.coords.latitude,
                    lng: pos.coords.longitude,
                    accuracy: pos.coords.accuracy
                });
                setGpsError(null);
            },
            (err) => {
                if (err.code === err.PERMISSION_DENIED) {
                    setGpsError('Konum izni reddedildi.');
                }
            },
            {
                enableHighAccuracy: true,
                maximumAge: 3000,
                timeout: 15000
            }
        );

        return () => {
            navigator.geolocation.clearWatch(watchId);
        };
    }, []);

    const handleMyLocationClick = () => {
        if (!navigator.geolocation) {
            alert('Cihazınız veya tarayıcınız konum özelliğini desteklemiyor.');
            return;
        }

        if (userLocation) {
            if (followUser) {
                setFollowUser(false);
            } else {
                setFollowUser(true);
                setFocusedCustomer(null);
                setCenterOnUserTrigger(c => c + 1);
            }
            return;
        }

        navigator.geolocation.getCurrentPosition(
            (pos) => {
                setUserLocation({
                    lat: pos.coords.latitude,
                    lng: pos.coords.longitude,
                    accuracy: pos.coords.accuracy
                });
                setGpsError(null);
                setFollowUser(true);
                setFocusedCustomer(null);
                setCenterOnUserTrigger(c => c + 1);
            },
            () => {
                setGpsError('Konum alınamadı.');
                alert('Konum alınamadı. Lütfen tarayıcı/cihaz konum iznini açın.');
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );
    };

    const isAuthenticatedMode = Boolean(initialCustomers);

    const [completedIds, setCompletedIds] = useState<string[]>(() => {
        if (initialCustomers) {
            return initialCustomers.filter(c => c.isDone).map(c => c.id);
        }
        try {
            const saved = localStorage.getItem('boyaci_completed_tasks');
            const savedIds: string[] = saved ? JSON.parse(saved) : [];
            return Array.from(new Set(savedIds));
        } catch {
            return [];
        }
    });

    const toggleCompleted = (id: string) => {
        const isCurrentlyDone = completedIds.includes(id);
        const next = isCurrentlyDone ? completedIds.filter(x => x !== id) : [...completedIds, id];
        setCompletedIds(next);

        if (!isAuthenticatedMode) {
            try {
                localStorage.setItem('boyaci_completed_tasks', JSON.stringify(next));
            } catch {}
        }
        if (onToggleTaskDone) {
            onToggleTaskDone(id, !isCurrentlyDone);
        }
    };

    // Parse data from URL query parameter or initialCustomers prop
    useEffect(() => {
        if (initialCustomers) {
            setCustomers(initialCustomers);
            setCompletedIds(initialCustomers.filter(c => c.isDone).map(c => c.id));
            return;
        }
        try {
            const params = new URLSearchParams(window.location.search);
            const dataParam = params.get('data');
            if (dataParam) {
                const binString = atob(dataParam);
                const bytes = new Uint8Array(binString.length);
                for (let i = 0; i < binString.length; i++) {
                    bytes[i] = binString.charCodeAt(i);
                }
                const jsonStr = new TextDecoder().decode(bytes);
                const parsed = JSON.parse(jsonStr) as PublicMapCustomer[];
                if (Array.isArray(parsed)) {
                    setCustomers(parsed);
                }
            }
        } catch (e) {
            console.error('Failed to parse public map data from url', e);
        }
    }, [initialCustomers]);

    // Unique districts with customer counts
    const districts = useMemo(() => {
        const counts = new Map<string, number>();
        customers.forEach(c => {
            const norm = c.d?.trim() ? c.d.trim().toLocaleUpperCase('tr-TR') : 'BELİRTİLMEMİŞ';
            counts.set(norm, (counts.get(norm) || 0) + 1);
        });
        return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0], 'tr-TR'));
    }, [customers]);

    // Filtered districts inside dropdown search
    const visibleDistricts = useMemo(() => {
        if (!districtSearch.trim()) return districts;
        const q = districtSearch.trim().toLocaleLowerCase('tr-TR');
        return districts.filter(([dist]) => dist.toLocaleLowerCase('tr-TR').includes(q));
    }, [districts, districtSearch]);

    // Customers filtered by selected district
    const filteredCustomers = useMemo(() => {
        if (!selectedDistrict) return customers;
        return customers.filter(c => {
            const norm = c.d?.trim() ? c.d.trim().toLocaleUpperCase('tr-TR') : 'BELİRTİLMEMİŞ';
            return norm === selectedDistrict;
        });
    }, [customers, selectedDistrict]);

    // Calculate intelligent offset/staggering for overlapping & close markers
    const displayCustomers = useMemo<DisplayCustomer[]>(() => {
        if (!filteredCustomers || filteredCustomers.length === 0) return [];

        const clusters: PublicMapCustomer[][] = [];
        const visited = new Set<string>();

        // Distance threshold: ~32 meters (roughly 0.00030 degrees)
        const THRESHOLD = 0.00030;

        for (let i = 0; i < filteredCustomers.length; i++) {
            const c1 = filteredCustomers[i];
            const id1 = c1.id || String(i);
            if (visited.has(id1)) continue;

            const cluster: PublicMapCustomer[] = [c1];
            visited.add(id1);

            for (let j = i + 1; j < filteredCustomers.length; j++) {
                const c2 = filteredCustomers[j];
                const id2 = c2.id || String(j);
                if (visited.has(id2)) continue;

                const dLat = c1.lat - c2.lat;
                const dLng = (c1.lng - c2.lng) * Math.cos((c1.lat * Math.PI) / 180);
                const dist = Math.sqrt(dLat * dLat + dLng * dLng);

                if (dist < THRESHOLD) {
                    cluster.push(c2);
                    visited.add(id2);
                }
            }
            clusters.push(cluster);
        }

        const mapById = new Map<string, DisplayCustomer>();

        clusters.forEach(cluster => {
            const count = cluster.length;
            if (count === 1) {
                const c = cluster[0];
                mapById.set(c.id, {
                    ...c,
                    displayLat: c.lat,
                    displayLng: c.lng,
                    clusterSize: 1,
                    clusterIndex: 0
                });
            } else {
                // Vertical & diagonal staggering
                // Height of badge is ~32px. In leaflet zoom 16/17, ~0.00028 lat provides ~45px clean separation.
                const latStep = 0.00028;
                const lngStep = 0.00015;
                const centerLat = cluster.reduce((sum, c) => sum + c.lat, 0) / count;
                const centerLng = cluster.reduce((sum, c) => sum + c.lng, 0) / count;

                cluster.forEach((c, idx) => {
                    const offsetFactor = idx - (count - 1) / 2;
                    const lngDirection = (idx % 2 === 0 ? -1 : 1) * (count > 2 ? 1 : 0.6);

                    const displayLat = centerLat + (offsetFactor * latStep);
                    const displayLng = centerLng + (lngDirection * lngStep);

                    mapById.set(c.id, {
                        ...c,
                        displayLat,
                        displayLng,
                        clusterSize: count,
                        clusterIndex: idx
                    });
                });
            }
        });

        // Maintain original array ordering
        return filteredCustomers.map((c) => mapById.get(c.id) || {
            ...c,
            displayLat: c.lat,
            displayLng: c.lng,
            clusterSize: 1,
            clusterIndex: 0
        });
    }, [filteredCustomers]);

    const initialCenter = useMemo(() => {
        if (customers.length === 0) return { lat: 37.2153, lng: 28.3636 };
        const lats = customers.map(c => c.lat);
        const lngs = customers.map(c => c.lng);
        return {
            lat: (Math.min(...lats) + Math.max(...lats)) / 2,
            lng: (Math.min(...lngs) + Math.max(...lngs)) / 2
        };
    }, [customers]);

    const todayStr = useMemo(() => {
        return new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });
    }, []);

    return (
        <div className="fixed inset-0 w-screen h-screen bg-slate-900 flex flex-col overflow-hidden font-sans select-none">
            <style>{`
                @keyframes gpsPulse {
                    0% { transform: scale(0.7); opacity: 0.9; }
                    100% { transform: scale(2.1); opacity: 0; }
                }
            `}</style>
            {/* Top Bar */}
            <header className="bg-slate-900 border-b border-slate-800 text-white px-3.5 sm:px-4 py-2.5 sm:py-3 shadow-lg z-[1100] flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/10 backdrop-blur-xs flex items-center justify-center shrink-0 shadow-xs">
                        <MapPin className="w-5 h-5 text-white" />
                    </div>
                    <div className="min-w-0">
                        <h1 className="font-black text-sm tracking-tight truncate">
                            Boyacı Günlük İş & Konum Haritası
                        </h1>
                        <p className="text-[11px] text-slate-400 truncate font-medium">
                            {todayStr} ·{' '}
                            {selectedDistrict ? (
                                <>
                                    <strong className="text-amber-300">{filteredCustomers.length}</strong> / {customers.length} Müşteri ({selectedDistrict})
                                </>
                            ) : (
                                <>
                                    <strong>{customers.length}</strong> Müşteri Haritada
                                </>
                            )}
                        </p>
                    </div>
                </div>

                {/* Professional Selectable District Filter Dropdown */}
                {districts.length > 0 && (
                    <div ref={districtMenuRef} className="relative order-3 sm:order-2 w-full sm:w-auto sm:min-w-[220px] sm:max-w-[260px]">
                        <div
                            className={`flex items-center rounded-xl border transition-all shadow-xs ${
                                selectedDistrict
                                    ? 'bg-amber-500/15 border-amber-400/70 ring-1 ring-amber-400/30'
                                    : isDistrictMenuOpen
                                        ? 'bg-slate-800 border-blue-400/80 ring-1 ring-blue-400/30'
                                        : 'bg-slate-800/90 border-slate-700 hover:border-slate-500'
                            }`}
                        >
                            <button
                                type="button"
                                onClick={() => {
                                    setIsDistrictMenuOpen(prev => {
                                        if (!prev) setDistrictSearch('');
                                        return !prev;
                                    });
                                }}
                                className="flex-1 flex items-center justify-between gap-2 px-3 py-1.5 text-left min-w-0 cursor-pointer"
                                aria-haspopup="listbox"
                                aria-expanded={isDistrictMenuOpen}
                            >
                                <div className="flex items-center gap-2 min-w-0">
                                    <Filter className={`w-3.5 h-3.5 shrink-0 ${selectedDistrict ? 'text-amber-400' : 'text-slate-400'}`} />
                                    <div className="flex items-center gap-1.5 min-w-0">
                                        <span className="text-[11px] font-medium text-slate-400 shrink-0">İlçe:</span>
                                        <span className={`text-xs font-extrabold truncate ${selectedDistrict ? 'text-amber-200' : 'text-white'}`}>
                                            {selectedDistrict || 'Tüm İlçeler'}
                                        </span>
                                    </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                    <span
                                        className={`text-[10px] font-black px-1.5 py-0.5 rounded-md tabular-nums ${
                                            selectedDistrict
                                                ? 'bg-amber-400/25 text-amber-200'
                                                : 'bg-slate-700 text-slate-200'
                                        }`}
                                    >
                                        {filteredCustomers.length}
                                    </span>
                                    <ChevronDown
                                        className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                                            isDistrictMenuOpen ? 'rotate-180 text-white' : ''
                                        }`}
                                    />
                                </div>
                            </button>
                            {selectedDistrict && (
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedDistrict('');
                                        setFocusedCustomer(null);
                                        setFollowUser(false);
                                        setIsDistrictMenuOpen(false);
                                    }}
                                    className="pr-2.5 pl-1 py-1.5 text-amber-300/80 hover:text-white transition-colors shrink-0 border-l border-amber-400/30"
                                    title="İlçe filtresini temizle"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>

                        {isDistrictMenuOpen && (
                            <div
                                role="listbox"
                                className="absolute left-0 sm:left-auto sm:right-0 top-full mt-2 w-full sm:w-72 bg-white text-slate-800 rounded-2xl shadow-2xl border border-slate-200/90 overflow-hidden z-[1200] animate-in fade-in zoom-in-95 duration-150"
                            >
                                <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                                    <div className="flex items-center gap-1.5">
                                        <Filter className="w-3.5 h-3.5 text-blue-600" />
                                        <span className="text-[11px] font-black uppercase tracking-wider text-slate-700">
                                            İlçe Seçimi
                                        </span>
                                    </div>
                                    {selectedDistrict && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setSelectedDistrict('');
                                                setFocusedCustomer(null);
                                                setFollowUser(false);
                                                setIsDistrictMenuOpen(false);
                                            }}
                                            className="text-[11px] font-bold text-rose-600 hover:text-rose-700 transition-colors cursor-pointer"
                                        >
                                            Temizle
                                        </button>
                                    )}
                                </div>

                                {districts.length > 5 && (
                                    <div className="p-2 bg-slate-50/60 border-b border-slate-100">
                                        <div className="relative">
                                            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                            <input
                                                type="text"
                                                value={districtSearch}
                                                onChange={(e) => setDistrictSearch(e.target.value)}
                                                placeholder="İlçe ara..."
                                                autoFocus
                                                className="w-full bg-white border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-400"
                                            />
                                        </div>
                                    </div>
                                )}

                                <div className="max-h-64 overflow-y-auto p-1.5 space-y-0.5 custom-scrollbar">
                                    {!districtSearch.trim() && (
                                        <button
                                            type="button"
                                            role="option"
                                            aria-selected={selectedDistrict === ''}
                                            onClick={() => {
                                                setSelectedDistrict('');
                                                setFocusedCustomer(null);
                                                setFollowUser(false);
                                                setIsDistrictMenuOpen(false);
                                            }}
                                            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all cursor-pointer ${
                                                selectedDistrict === ''
                                                    ? 'bg-blue-50 text-blue-700 font-black border border-blue-200'
                                                    : 'text-slate-700 font-bold hover:bg-slate-100 border border-transparent'
                                            }`}
                                        >
                                            <span className="flex items-center gap-2">
                                                <span
                                                    className={`w-4 h-4 rounded-md flex items-center justify-center shrink-0 ${
                                                        selectedDistrict === ''
                                                            ? 'bg-blue-600 text-white'
                                                            : 'border border-slate-300 bg-white'
                                                    }`}
                                                >
                                                    {selectedDistrict === '' && <Check className="w-3 h-3 stroke-[3]" />}
                                                </span>
                                                <span>Tüm İlçeler</span>
                                            </span>
                                            <span
                                                className={`text-[10.5px] font-black px-2 py-0.5 rounded-full tabular-nums ${
                                                    selectedDistrict === ''
                                                        ? 'bg-blue-600 text-white'
                                                        : 'bg-slate-100 text-slate-600'
                                                }`}
                                            >
                                                {customers.length}
                                            </span>
                                        </button>
                                    )}

                                    {!districtSearch.trim() && districts.length > 0 && (
                                        <div className="my-1 border-t border-slate-100" />
                                    )}

                                    {visibleDistricts.length === 0 ? (
                                        <div className="py-6 text-center text-xs text-slate-400">
                                            Eşleşen ilçe bulunamadı.
                                        </div>
                                    ) : (
                                        visibleDistricts.map(([dist, count]) => {
                                            const isSelected = selectedDistrict === dist;
                                            return (
                                                <button
                                                    key={dist}
                                                    type="button"
                                                    role="option"
                                                    aria-selected={isSelected}
                                                    onClick={() => {
                                                        setSelectedDistrict(isSelected ? '' : dist);
                                                        setFocusedCustomer(null);
                                                        setFollowUser(false);
                                                        setIsDistrictMenuOpen(false);
                                                    }}
                                                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all cursor-pointer ${
                                                        isSelected
                                                            ? 'bg-amber-50 text-amber-900 font-black border border-amber-300'
                                                            : 'text-slate-700 font-semibold hover:bg-slate-100 border border-transparent'
                                                    }`}
                                                >
                                                    <span className="flex items-center gap-2 min-w-0">
                                                        <span
                                                            className={`w-4 h-4 rounded-md flex items-center justify-center shrink-0 ${
                                                                isSelected
                                                                    ? 'bg-amber-500 text-white'
                                                                    : 'border border-slate-300 bg-white'
                                                            }`}
                                                        >
                                                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                                                        </span>
                                                        <span className="truncate">{dist}</span>
                                                    </span>
                                                    <span
                                                        className={`text-[10.5px] font-black px-2 py-0.5 rounded-full tabular-nums shrink-0 ${
                                                            isSelected
                                                                ? 'bg-amber-500 text-white'
                                                                : 'bg-slate-100 text-slate-600'
                                                        }`}
                                                    >
                                                        {count}
                                                    </span>
                                                </button>
                                            );
                                        })
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                <div className="flex items-center gap-1.5 shrink-0 order-2 sm:order-3">
                    <button
                        type="button"
                        onClick={() => setIsDrawerOpen(prev => !prev)}
                        className="bg-white/15 hover:bg-white/25 border border-white/10 text-white text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition-all shadow-xs"
                    >
                        <List className="w-4 h-4" />
                        <span className="text-[11px]">{isDrawerOpen ? 'Haritayı Büyüt' : 'Listeyi Aç'}</span>
                    </button>
                    {onClose && (
                        <button
                            type="button"
                            onClick={onClose}
                            className="bg-white/15 hover:bg-white/25 border border-white/10 text-white text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition-all shadow-xs ml-0.5"
                            title="Kapat"
                        >
                            <X className="w-4 h-4" />
                            <span className="hidden sm:inline">Kapat</span>
                        </button>
                    )}
                </div>
            </header>

            {/* Map Area */}
            <main className="flex-1 relative w-full h-full bg-slate-100">
                {/* Floating Map Controls (Sokak / Uydu + Canlı Konumum) */}
                {customers.length > 0 && (
                    <div className="absolute top-3 right-3 z-[400] flex flex-col items-end gap-2">
                        <div className="bg-white/95 backdrop-blur-xs p-1 rounded-xl shadow-lg border border-slate-300 flex items-center gap-1">
                            <button
                                type="button"
                                onClick={() => setMapType('streets')}
                                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                                    mapType === 'streets'
                                        ? 'bg-blue-600 text-white shadow-xs'
                                        : 'text-slate-700 hover:bg-slate-100'
                                }`}
                            >
                                <MapIcon className="w-3.5 h-3.5" />
                                <span>Sokak</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setMapType('hybrid')}
                                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                                    mapType === 'hybrid'
                                        ? 'bg-blue-600 text-white shadow-xs'
                                        : 'text-slate-700 hover:bg-slate-100'
                                }`}
                            >
                                <Layers className="w-3.5 h-3.5" />
                                <span>Uydu</span>
                            </button>
                        </div>

                        <button
                            type="button"
                            onClick={handleMyLocationClick}
                            className={`px-3 py-2 rounded-xl shadow-lg border text-xs font-black flex items-center gap-1.5 transition-all active:scale-95 ${
                                followUser
                                    ? 'bg-blue-600 text-white border-blue-400 shadow-blue-600/40'
                                    : userLocation
                                        ? 'bg-white/95 text-blue-700 border-slate-300 hover:bg-blue-50'
                                        : 'bg-white/95 text-slate-700 border-slate-300 hover:bg-slate-100'
                            }`}
                            title={gpsError || (followUser ? 'Canlı konum takibi açık (kapatmak için tıklayın)' : 'Konumuma git ve canlı takip et')}
                        >
                            <LocateFixed className={`w-4 h-4 ${followUser ? 'animate-pulse text-white' : 'text-blue-600'}`} />
                            <span>
                                {followUser
                                    ? 'Takip Açık'
                                    : userLocation
                                        ? 'Konumuma Git'
                                        : 'Konumumu Bul'}
                            </span>
                        </button>
                    </div>
                )}

                {customers.length === 0 ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-slate-500 z-10 bg-white">
                        <MapPin className="w-16 h-16 text-blue-500 mb-3 animate-bounce" />
                        <h2 className="font-black text-lg text-slate-800">Haritada Konum Bulunamadı</h2>
                        <p className="text-xs text-slate-500 max-w-sm mt-1 leading-relaxed">
                            Bağlantıdaki konum verisi okunamadı veya henüz hiçbir müşteri konumu eklenmemiş. Lütfen yöneticinizden güncel listeyi tekrar isteyin.
                        </p>
                    </div>
                ) : (
                    <MapContainer
                        center={[initialCenter.lat, initialCenter.lng]}
                        zoom={13}
                        maxZoom={20}
                        style={{ height: '100%', width: '100%', zIndex: 1 }}
                    >
                        {mapType === 'streets' ? (
                            <TileLayer
                                key="streets"
                                attribution="&copy; Google Maps"
                                url="https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}"
                                subdomains={['mt0', 'mt1', 'mt2', 'mt3']}
                                maxZoom={20}
                            />
                        ) : (
                            <TileLayer
                                key="hybrid"
                                attribution="&copy; Google Maps"
                                url="https://{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}"
                                subdomains={['mt0', 'mt1', 'mt2', 'mt3']}
                                maxZoom={20}
                            />
                        )}

                        {/* Connecting dashed guide lines & anchor dots for clustered/offset markers */}
                        {displayCustomers.map((c, idx) => {
                            if (c.clusterSize <= 1) return null;
                            return (
                                <React.Fragment key={`cluster-guide-${c.id || idx}`}>
                                    <Polyline
                                        positions={[
                                            [c.lat, c.lng],
                                            [c.displayLat, c.displayLng]
                                        ]}
                                        pathOptions={{
                                            color: '#2563eb',
                                            weight: 2,
                                            dashArray: '4, 4',
                                            opacity: 0.7
                                        }}
                                    />
                                    <CircleMarker
                                        center={[c.lat, c.lng]}
                                        radius={4}
                                        pathOptions={{
                                            fillColor: '#2563eb',
                                            fillOpacity: 0.9,
                                            color: '#ffffff',
                                            weight: 1.5
                                        }}
                                    />
                                </React.Fragment>
                            );
                        })}

                        {/* Marker Badges */}
                        {displayCustomers.map((c, idx) => {
                            const isDone = completedIds.includes(c.id);
                            const isFocused = focusedCustomer?.id === c.id;
                            const customIcon = createCustomMarkerIcon(idx + 1, c.n, c.p, isDone, isFocused);

                            return (
                                <Marker
                                    key={c.id || idx}
                                    ref={(ref) => { markerRefs.current[c.id] = ref; }}
                                    position={[c.displayLat, c.displayLng]}
                                    icon={customIcon}
                                    zIndexOffset={isFocused ? 10000 : (isDone ? 50 : 200 + idx)}
                                    eventHandlers={{
                                        click: () => {
                                            setFocusedCustomer(c);
                                        },
                                        popupclose: () => {
                                            setFocusedCustomer(prev => (prev?.id === c.id ? null : prev));
                                        }
                                    }}
                                >
                                    <Popup
                                        className="custom-popup"
                                        closeButton={true}
                                        eventHandlers={{
                                            remove: () => {
                                                setFocusedCustomer(prev => (prev?.id === c.id ? null : prev));
                                            }
                                        }}
                                    >
                                        <div className="p-1 space-y-2 max-w-[260px] text-slate-800">
                                            <div className="flex items-center gap-1.5">
                                                <span className="bg-blue-600 text-white font-black text-[10.5px] px-2 py-0.5 rounded-full shrink-0">
                                                    #{idx + 1}
                                                </span>
                                                <h3 className="font-extrabold text-[13px] text-slate-900 truncate">
                                                    {c.n}
                                                </h3>
                                            </div>

                                            <p className="text-[11.5px] text-slate-600 leading-snug">
                                                {c.d && <strong className="text-slate-800">{c.d} · </strong>}
                                                {c.a || 'Adres belirtilmemiş'}
                                            </p>

                                            {c.m && (
                                                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2 text-[11px] text-slate-800">
                                                    <strong className="text-slate-700">Boyacı Notu:</strong> {c.m}
                                                </div>
                                            )}

                                            <div className="pt-2 border-t border-slate-200 flex flex-col gap-1.5">
                                                {c.p && (
                                                    <a
                                                        href={`tel:${c.p}`}
                                                        className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold py-2 px-3 rounded-xl flex items-center justify-center gap-2 shadow-xs active:scale-95 transition-all"
                                                    >
                                                        <Phone className="w-3.5 h-3.5" />
                                                        <span>Müşteriyi Ara ({c.p})</span>
                                                    </a>
                                                )}
                                                <a
                                                    href={`https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold py-2 px-3 rounded-xl flex items-center justify-center gap-2 shadow-xs active:scale-95 transition-all"
                                                >
                                                    <Navigation className="w-3.5 h-3.5" />
                                                    <span>Google Haritalar ile Yol Tarifi Al</span>
                                                </a>
                                                <button
                                                    type="button"
                                                    onClick={() => toggleCompleted(c.id)}
                                                    className={`text-xs font-bold py-1.5 px-3 rounded-xl border flex items-center justify-center gap-1.5 transition-all ${
                                                        isDone 
                                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-300' 
                                                            : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                                                    }`}
                                                >
                                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                                    <span>{isDone ? 'Boya Tamamlandı (İptal Et)' : 'Boyayı Tamamlandı İşaretle'}</span>
                                                </button>
                                            </div>
                                        </div>
                                    </Popup>
                                </Marker>
                            );
                        })}

                        {/* User Live GPS Location Marker & Accuracy Circle */}
                        {userLocation && (
                            <>
                                {userLocation.accuracy && userLocation.accuracy < 1500 && (
                                    <Circle
                                        center={[userLocation.lat, userLocation.lng]}
                                        radius={userLocation.accuracy}
                                        pathOptions={{
                                            color: '#3b82f6',
                                            weight: 1,
                                            fillColor: '#3b82f6',
                                            fillOpacity: 0.12
                                        }}
                                    />
                                )}
                                <Marker
                                    position={[userLocation.lat, userLocation.lng]}
                                    icon={createUserLocationIcon()}
                                    zIndexOffset={20000}
                                >
                                    <Popup className="custom-popup" closeButton={true}>
                                        <div className="p-1 text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                            <LocateFixed className="w-4 h-4 text-blue-600" />
                                            <span>Sizin Canlı Konumunuz</span>
                                        </div>
                                    </Popup>
                                </Marker>
                            </>
                        )}

                        <MapController
                            customers={displayCustomers}
                            focusedCustomer={focusedCustomer}
                            markerRefs={markerRefs}
                            selectedDistrict={selectedDistrict}
                            userLocation={userLocation}
                            followUser={followUser}
                            onUserDrag={() => setFollowUser(false)}
                            centerOnUserTrigger={centerOnUserTrigger}
                        />
                    </MapContainer>
                )}
            </main>

            {/* Bottom Collapsible Customer Drawer / List */}
            {customers.length > 0 && (
                <div
                    className={`bg-white border-t border-slate-200 shadow-2xl z-[1000] flex flex-col transition-all duration-300 ease-in-out shrink-0 ${
                        isDrawerOpen ? 'max-h-[42vh]' : 'max-h-[50px]'
                    }`}
                >
                    {/* Drawer Header Toggle Bar */}
                    <button
                        type="button"
                        onClick={() => setIsDrawerOpen(prev => !prev)}
                        className="w-full px-4 py-2.5 bg-slate-50 hover:bg-slate-100 flex items-center justify-between border-b border-slate-200 text-slate-700 text-xs font-bold cursor-pointer transition-colors"
                    >
                        <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-blue-500 animate-ping" />
                            <span>
                                Müşteri & Adres Listesi ({filteredCustomers.length}
                                {selectedDistrict ? ` / ${customers.length}` : ''} Müşteri)
                            </span>
                            {filteredCustomers.filter(c => completedIds.includes(c.id)).length > 0 && (
                                <span className="bg-emerald-100 text-emerald-800 text-[10px] px-2 py-0.5 rounded-full font-black">
                                    {filteredCustomers.filter(c => completedIds.includes(c.id)).length} / {filteredCustomers.length} Bitti
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-1 text-slate-500">
                            <span className="text-[11px] font-medium">{isDrawerOpen ? 'Küçült' : 'Listeyi Aç'}</span>
                            {isDrawerOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                        </div>
                    </button>

                    {/* Scrollable Customer Cards */}
                    {isDrawerOpen && (
                        <div className="p-3 overflow-y-auto space-y-2 flex-1 custom-scrollbar bg-slate-100/60">
                            {filteredCustomers.map((c, idx) => {
                                const isDone = completedIds.includes(c.id);
                                return (
                                    <div
                                        key={c.id || idx}
                                        onClick={() => setFocusedCustomer(c)}
                                        className={`p-3 rounded-xl border transition-all cursor-pointer ${
                                            isDone 
                                                ? 'bg-emerald-50/70 border-emerald-300 opacity-80' 
                                                : 'bg-white border-slate-200 hover:border-blue-300 shadow-xs'
                                        }`}
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="flex items-start gap-2.5 flex-1 min-w-0 pr-1">
                                                <span className={`w-6 h-6 rounded-lg text-white font-black text-xs flex items-center justify-center shrink-0 mt-0.5 shadow-2xs ${
                                                    isDone ? 'bg-emerald-600' : 'bg-blue-600'
                                                }`}>
                                                    {isDone ? '✓' : idx + 1}
                                                </span>
                                                <div className="flex-1 min-w-0">
                                                    <h4 className={`font-black text-xs uppercase leading-tight ${isDone ? 'line-through text-slate-500' : 'text-slate-900'}`}>
                                                        {c.n}
                                                    </h4>
                                                    <p className="text-[11.5px] text-slate-600 mt-1 leading-snug break-words">
                                                        {c.d && <strong className="text-slate-800">{c.d} · </strong>}
                                                        {c.a || 'Adres yok'}
                                                    </p>
                                                </div>
                                            </div>

                                            {/* Action Buttons for Each Customer */}
                                            <div className="flex items-center gap-1.5 shrink-0" onClick={e => e.stopPropagation()}>
                                                {c.p && (
                                                    <a
                                                        href={`tel:${c.p}`}
                                                        className="w-8 h-8 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center justify-center active:scale-95 transition-all shadow-2xs"
                                                        title="Telefonla Ara"
                                                    >
                                                        <Phone className="w-3.5 h-3.5" />
                                                    </a>
                                                )}
                                                <a
                                                    href={`https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-black text-[11px] flex items-center gap-1 active:scale-95 transition-all shadow-2xs"
                                                    title="Yol Tarifi Al"
                                                >
                                                    <Navigation className="w-3.5 h-3.5" />
                                                    <span>Git</span>
                                                </a>
                                            </div>
                                        </div>

                                        {c.m && (
                                            <div className="mt-2 text-[10.5px] bg-slate-50 text-slate-700 border border-slate-200 rounded px-2 py-1">
                                                <strong>Not:</strong> {c.m}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};
