import React, { useEffect, useState, useRef } from 'react';
import { X, Check, Loader2, MapPin, Hand, LocateFixed } from 'lucide-react';
import InteractiveMap from './InteractiveMap';

interface LocationPreviewModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (locationUrl: string) => void;
    initialCoords?: { lat: number; lng: number } | null;
}

const LocationPreviewModal: React.FC<LocationPreviewModalProps> = ({ isOpen, onClose, onConfirm, initialCoords }) => {
    const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
    const [userLocation, setUserLocation] = useState<{ lat: number; lng: number; accuracy?: number } | null>(null);
    const [manualCoords, setManualCoords] = useState<{ lat: number; lng: number } | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [mode, setMode] = useState<'auto' | 'manual'>('auto');
    const [centerOnUserTrigger, setCenterOnUserTrigger] = useState(0);
    const hasInitialFixRef = useRef(false);

    // Modal açıldığında canlı GPS konumunu izle
    useEffect(() => {
        if (!isOpen) {
            setCoords(null);
            setUserLocation(null);
            setManualCoords(null);
            setLoading(true);
            setError(null);
            hasInitialFixRef.current = false;
            return;
        }

        setMode('auto'); // Reset to auto on open
        setManualCoords(null);
        setError(null);
        hasInitialFixRef.current = Boolean(initialCoords);

        if (initialCoords) {
            setCoords(initialCoords);
            setLoading(false);
        } else {
            setLoading(true);
        }

        if (typeof navigator === 'undefined' || !navigator.geolocation) {
            if (!initialCoords) {
                setError('Tarayıcı konum özelliğini desteklemiyor.');
                setLoading(false);
            }
            return;
        }

        const watchId = navigator.geolocation.watchPosition(
            (position) => {
                const live = {
                    lat: position.coords.latitude,
                    lng: position.coords.longitude,
                    accuracy: position.coords.accuracy
                };
                setUserLocation(live);
                setError(null);

                if (!hasInitialFixRef.current) {
                    hasInitialFixRef.current = true;
                    setCoords({ lat: live.lat, lng: live.lng });
                    setLoading(false);
                }
            },
            (err) => {
                console.error('Konum alma hatası:', err);
                if (!hasInitialFixRef.current) {
                    setError('Konum alınamadı. Lütfen konum izni verdiğinizden emin olun.');
                    setLoading(false);
                }
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 2000 }
        );

        return () => {
            navigator.geolocation.clearWatch(watchId);
        };
    }, [isOpen, initialCoords]);

    // Update manual coords when switching to manual mode
    useEffect(() => {
        if (mode === 'manual' && coords && !manualCoords) {
            setManualCoords(coords);
        }
    }, [mode, coords, manualCoords]);

    if (!isOpen) return null;

    const handleGoToMyLocation = () => {
        if (!navigator.geolocation) {
            alert('Cihazınız veya tarayıcınız konum özelliğini desteklemiyor.');
            return;
        }

        if (userLocation) {
            if (mode === 'auto') {
                setCoords({ lat: userLocation.lat, lng: userLocation.lng });
            } else {
                setManualCoords({ lat: userLocation.lat, lng: userLocation.lng });
            }
            setCenterOnUserTrigger(c => c + 1);
            return;
        }

        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const live = {
                    lat: pos.coords.latitude,
                    lng: pos.coords.longitude,
                    accuracy: pos.coords.accuracy
                };
                setUserLocation(live);
                setError(null);
                if (mode === 'auto') {
                    setCoords({ lat: live.lat, lng: live.lng });
                } else {
                    setManualCoords({ lat: live.lat, lng: live.lng });
                }
                setLoading(false);
                setCenterOnUserTrigger(c => c + 1);
            },
            () => {
                alert('Konum alınamadı. Lütfen tarayıcı/cihaz konum iznini kontrol edin.');
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );
    };

    const handleConfirm = () => {
        const targetCoords = mode === 'manual' ? manualCoords : (coords || userLocation);

        if (targetCoords) {
            // Google Maps linki oluştur (q parametresi ile)
            const url = `https://www.google.com/maps?q=${targetCoords.lat},${targetCoords.lng}`;
            onConfirm(url);
        }
    };

    const activeCoords = mode === 'manual'
        ? (manualCoords || coords || userLocation || { lat: 37.2153, lng: 28.3636 })
        : (coords || userLocation);

    const displayGpsCoords = userLocation || coords;

    return (
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div
                className="bg-slate-900 border border-slate-700 rounded-xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between p-4 border-b border-slate-800 bg-slate-900/50">
                    <h3 className="text-lg font-semibold text-slate-200 flex items-center gap-2">
                        <MapPin className="w-5 h-5 text-blue-400" />
                        Konum Ekle
                    </h3>
                    <button
                        onClick={onClose}
                        className="text-slate-400 hover:text-white transition-colors p-1 rounded-full hover:bg-slate-800"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Mode Toggles */}
                <div className="px-4 pt-4">
                    <div className="flex bg-slate-800 p-1 rounded-lg">
                        <button
                            className={`flex-1 py-1.5 text-sm font-medium rounded-md transition-all flex items-center justify-center gap-2 ${mode === 'auto' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}
                            onClick={() => setMode('auto')}
                        >
                            <LocateFixed className={`w-4 h-4 ${mode === 'auto' && loading ? 'animate-spin' : ''}`} />
                            GPS (Otomatik)
                        </button>
                        <button
                            className={`flex-1 py-1.5 text-sm font-medium rounded-md transition-all flex items-center justify-center gap-2 ${mode === 'manual' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}
                            onClick={() => setMode('manual')}
                        >
                            <Hand className="w-4 h-4" />
                            Haritadan Seç (Manuel)
                        </button>
                    </div>
                </div>

                {/* Content */}
                <div className="w-full h-[400px] bg-slate-100 relative mt-4">
                    {mode === 'auto' ? (
                        <>
                            {loading ? (
                                <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-300 gap-3 bg-slate-900 z-10">
                                    <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
                                    <p>Mevcut konumunuz alınıyor...</p>
                                </div>
                            ) : error ? (
                                <div className="absolute inset-0 flex flex-col items-center justify-center text-red-400 gap-3 bg-slate-900 p-6 text-center z-10">
                                    <MapPin className="w-12 h-12 opacity-50" />
                                    <p>{error}</p>
                                    <button
                                        onClick={() => {
                                            setLoading(true);
                                            setError(null);
                                            navigator.geolocation.getCurrentPosition(
                                                (pos) => {
                                                    const live = {
                                                        lat: pos.coords.latitude,
                                                        lng: pos.coords.longitude,
                                                        accuracy: pos.coords.accuracy
                                                    };
                                                    setUserLocation(live);
                                                    setCoords({ lat: live.lat, lng: live.lng });
                                                    hasInitialFixRef.current = true;
                                                    setLoading(false);
                                                },
                                                () => { setError('Konum tekrar alınamadı.'); setLoading(false); },
                                                { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
                                            );
                                        }}
                                        className="mt-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 rounded-lg text-sm text-white border border-slate-600 transition-colors"
                                    >
                                        Tekrar Dene
                                    </button>
                                </div>
                            ) : coords ? (
                                <div className="w-full h-full relative">
                                    <InteractiveMap
                                        initialCoords={coords}
                                        userLocation={userLocation}
                                        centerOnUserTrigger={centerOnUserTrigger}
                                        onLocationSelect={(lat, lng) => {
                                            setManualCoords({ lat, lng });
                                            setMode('manual');
                                        }}
                                    />
                                    <button
                                        type="button"
                                        onClick={handleGoToMyLocation}
                                        className="absolute bottom-2 right-2 z-[400] bg-white/95 hover:bg-blue-50 text-blue-700 border border-slate-300 text-xs font-bold px-2.5 py-1.5 rounded-lg shadow-md flex items-center gap-1.5 transition-all active:scale-95"
                                        title="Mevcut canlı GPS konumuma git ve seç"
                                    >
                                        <LocateFixed className="w-3.5 h-3.5 text-blue-600" />
                                        <span>Mevcut Konumum</span>
                                    </button>
                                    {displayGpsCoords && (
                                        <div className="absolute bottom-2 left-2 z-[400] bg-black/80 text-white text-[10.5px] font-mono px-2.5 py-1 rounded-md shadow pointer-events-none backdrop-blur-xs flex items-center gap-1.5 border border-white/15">
                                            <span className={`w-2 h-2 rounded-full ${userLocation ? 'bg-blue-400 animate-pulse' : 'bg-slate-400'}`} />
                                            <span>
                                                {userLocation ? 'Canlı GPS:' : 'Kayıtlı:'} {displayGpsCoords.lat.toFixed(6)}, {displayGpsCoords.lng.toFixed(6)}
                                                {userLocation?.accuracy ? ` (±${Math.round(userLocation.accuracy)}m)` : ''}
                                            </span>
                                        </div>
                                    )}
                                </div>
                            ) : null}
                        </>
                    ) : (
                        /* Manual Mode uses InteractiveMap */
                        <div className="w-full h-full relative">
                            <InteractiveMap
                                initialCoords={activeCoords || { lat: 37.2153, lng: 28.3636 }}
                                userLocation={userLocation}
                                centerOnUserTrigger={centerOnUserTrigger}
                                onLocationSelect={(lat, lng) => setManualCoords({ lat, lng })}
                            />
                            <button
                                type="button"
                                onClick={handleGoToMyLocation}
                                className="absolute bottom-2 right-2 z-[400] bg-white/95 hover:bg-blue-50 text-blue-700 border border-slate-300 text-xs font-bold px-2.5 py-1.5 rounded-lg shadow-md flex items-center gap-1.5 transition-all active:scale-95"
                                title="Mevcut canlı GPS konumuma git"
                            >
                                <LocateFixed className="w-3.5 h-3.5 text-blue-600" />
                                <span>Mevcut Konumum</span>
                            </button>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="p-4 border-t border-slate-800 bg-slate-900/50 flex justify-end gap-3">
                    <button
                        onClick={onClose}
                        className="px-4 py-2 text-sm font-medium text-slate-400 hover:text-white transition-colors"
                    >
                        İptal
                    </button>
                    <button
                        onClick={handleConfirm}
                        disabled={mode === 'auto' ? (loading || !!error || !(coords || userLocation)) : (!manualCoords && !coords)}
                        className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-all shadow-lg shadow-blue-900/20"
                    >
                        <Check className="w-4 h-4" />
                        {mode === 'manual' ? 'Seçili Konumu Kaydet' : 'Bu Konumu Kullan'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default LocationPreviewModal;
