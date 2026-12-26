import React, { useState, useEffect, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, useMapEvents, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Layers, Map as MapIcon, LocateFixed } from 'lucide-react';

// Fix for default marker icons missing in build
import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';

const DefaultIcon = L.icon({
    iconUrl: icon,
    shadowUrl: iconShadow,
    iconSize: [25, 41],
    iconAnchor: [12, 41]
});

L.Marker.prototype.options.icon = DefaultIcon;

const createUserLocationIcon = () => {
    return L.divIcon({
        className: 'user-gps-marker',
        html: `
            <div style="position: relative; width: 28px; height: 28px; transform: translate(-50%, -50%); display: flex; align-items: center; justify-content: center;">
                <span style="position: absolute; inset: 0; border-radius: 50%; background: rgba(37, 99, 235, 0.35); animation: interactiveGpsPulse 1.8s infinite ease-out;"></span>
                <span style="position: relative; width: 14px; height: 14px; border-radius: 50%; background: #2563eb; border: 3px solid #ffffff; box-shadow: 0 2px 8px rgba(0,0,0,0.45);"></span>
            </div>
        `,
        iconSize: [0, 0],
        iconAnchor: [0, 0]
    });
};

interface InteractiveMapProps {
    initialCoords: { lat: number, lng: number };
    onLocationSelect: (lat: number, lng: number) => void;
    userLocation?: { lat: number, lng: number, accuracy?: number } | null;
    centerOnUserTrigger?: number;
}

const LocationMarker: React.FC<{ initialCoords: { lat: number, lng: number }, onLocationSelect: (lat: number, lng: number) => void }> = ({ initialCoords, onLocationSelect }) => {
    const [position, setPosition] = useState<{ lat: number, lng: number }>(initialCoords);

    useMapEvents({
        click(e) {
            setPosition(e.latlng);
            onLocationSelect(e.latlng.lat, e.latlng.lng);
        },
    });

    // Update internal position if initialCoords changes numerically
    useEffect(() => {
        setPosition(prev => {
            if (prev.lat === initialCoords.lat && prev.lng === initialCoords.lng) return prev;
            return initialCoords;
        });
    }, [initialCoords.lat, initialCoords.lng]);

    return (
        <Marker
            position={position}
            draggable={true}
            eventHandlers={{
                dragend: (e) => {
                    const marker = e.target;
                    const latlng = marker.getLatLng();
                    setPosition(latlng);
                    onLocationSelect(latlng.lat, latlng.lng);
                }
            }}
        />
    );
};

// Helper component to update view when coordinates actually change or user requests centering
const MapUpdater: React.FC<{
    center: { lat: number, lng: number };
    userLocation?: { lat: number, lng: number, accuracy?: number } | null;
    centerOnUserTrigger?: number;
}> = ({ center, userLocation, centerOnUserTrigger }) => {
    const map = useMap();
    const prevCenterRef = useRef<{ lat: number; lng: number }>({ lat: center.lat, lng: center.lng });
    const prevTriggerRef = useRef<number>(centerOnUserTrigger || 0);

    useEffect(() => {
        if (prevCenterRef.current.lat !== center.lat || prevCenterRef.current.lng !== center.lng) {
            prevCenterRef.current = { lat: center.lat, lng: center.lng };
            map.setView([center.lat, center.lng], map.getZoom());
        }
    }, [center.lat, center.lng, map]);

    useEffect(() => {
        const trigger = centerOnUserTrigger || 0;
        if (trigger === prevTriggerRef.current) return;
        prevTriggerRef.current = trigger;
        if (userLocation) {
            map.flyTo([userLocation.lat, userLocation.lng], Math.max(map.getZoom(), 17), { duration: 0.6 });
        }
    }, [centerOnUserTrigger, userLocation, map]);

    return null;
};

const InteractiveMap: React.FC<InteractiveMapProps> = ({ initialCoords, onLocationSelect, userLocation, centerOnUserTrigger }) => {
    const [mapType, setMapType] = useState<'streets' | 'hybrid'>('hybrid');

    return (
        <div className="relative w-full h-full">
            <style>{`
                @keyframes interactiveGpsPulse {
                    0% { transform: scale(0.7); opacity: 0.9; }
                    100% { transform: scale(2.1); opacity: 0; }
                }
            `}</style>
            {/* Map Type Switcher (Sokak / Uydu) */}
            <div className="absolute top-2 right-2 z-[400] bg-white/95 backdrop-blur-xs p-1 rounded-lg shadow-md border border-slate-300 flex items-center gap-1">
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        setMapType('streets');
                    }}
                    className={`px-2.5 py-1 text-xs font-bold rounded-md transition-all flex items-center gap-1 ${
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
                    onClick={(e) => {
                        e.stopPropagation();
                        setMapType('hybrid');
                    }}
                    className={`px-2.5 py-1 text-xs font-bold rounded-md transition-all flex items-center gap-1 ${
                        mapType === 'hybrid'
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'text-slate-700 hover:bg-slate-100'
                    }`}
                >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Uydu</span>
                </button>
            </div>

            <MapContainer
                center={[initialCoords.lat, initialCoords.lng]}
                zoom={16}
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

                {/* User Live GPS Location (Pulsing Blue Dot & Accuracy Circle) */}
                {userLocation && (
                    <>
                        {userLocation.accuracy && userLocation.accuracy < 1500 && (
                            <Circle
                                center={[userLocation.lat, userLocation.lng]}
                                radius={userLocation.accuracy}
                                pathOptions={{
                                    color: '#3b82f6',
                                    weight: 1.5,
                                    fillColor: '#3b82f6',
                                    fillOpacity: 0.14
                                }}
                            />
                        )}
                        <Marker
                            position={[userLocation.lat, userLocation.lng]}
                            icon={createUserLocationIcon()}
                            zIndexOffset={1000}
                        >
                            <Popup>
                                <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                    <LocateFixed className="w-3.5 h-3.5 text-blue-600" />
                                    <span>Mevcut Konumunuz (Canlı GPS)</span>
                                </div>
                            </Popup>
                        </Marker>
                    </>
                )}

                <LocationMarker initialCoords={initialCoords} onLocationSelect={onLocationSelect} />
                <MapUpdater
                    center={initialCoords}
                    userLocation={userLocation}
                    centerOnUserTrigger={centerOnUserTrigger}
                />
            </MapContainer>
        </div>
    );
};

export default InteractiveMap;
