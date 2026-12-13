// NavlogView.fixed-v43.jsx — 2026-12-14 (fixed-v42 + 入力中欄のハイライト移動 (本人希望): テンキーの順送りに合わせて、入力している欄の周りに明るい青枠と発光を表示し、欄から欄へ移るのが目で追えるようにした。順送り時は元の欄のフォーカス枠を消して二重表示を防ぐ。Takeoff 欄も同じハイライト。それ以外は fixed-v42 のまま)
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { SafeIcon } from './SharedComponents';
import { renderQRCode } from './qrcode';
import jsQR from './jsqr';

// ▼ pdf-lib / pdf.js は npm バンドルから静的 import する (2026-11-16 fixed-v14)。
//    従来は cdnjs から都度ロードしていたため、オフラインで起動したセッションでは
//    EXPORT の書き込みと手動選択の解析が失敗していた。ワーカーもバンドル内
//    アセットを指すため、precache に含まれオフラインで動作する。
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.js?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

import { 
    WMO_CODES, 
    ICAO_COORDS, 
    ADEQUATE_AIRPORTS, 
    REG_MAP, 
    MAX_ALT_DATA, 
    ICAO_TZ, 
    DEFAULT_FLIGHT_PLAN_DATA 
} from '../data/flightData';
import { findTransferAlt } from '../data/transferAltData';

// 主要FIRの名称マッピング
const FIR_NAMES = {
    "RJJJ": "Fukuoka", "RJTG": "Tokyo", "ROIG": "Naha", "RKRR": "Incheon", "ZBAA": "Beijing", 
    "ZSHA": "Shanghai", "ZGZU": "Guangzhou", "ZJSA": "Sanya", "ZCZC": "Wuhan", "ZHWZ": "Zhanjiang",
    "ZWUQ": "Urumqi", "ZYSH": "Shenyang", "ZPKM": "Kunming", "VHHH": "Hong Kong", "RCAA": "Taipei",
    "RPHI": "Manila", "VVHM": "Ho Chi Minh", "VVNB": "Hanoi", "VTBB": "Bangkok", "WMFC": "Kuala Lumpur",
    "WSJC": "Singapore", "WIIF": "Jakarta", "WAAF": "Ujung Pandang", "VDEF": "Phnom Penh",
    "VLVT": "Vientiane", "VYYF": "Yangon", "VGFR": "Dhaka", "VECF": "Kolkata", "VIDF": "Delhi",
    "VABF": "Mumbai", "VOMF": "Chennai", "OPKR": "Karachi", "OPLR": "Lahore", "OAKX": "Kabul",
    "UHHH": "Khabarovsk", "UHMM": "Magadan", "UHPP": "Petropavlovsk-Kamchatsky", "UHWW": "Vladivostok",
    "PAZA": "Anchorage", "KZOA": "Oakland", "KZSEA": "Seattle", "KZLA": "Los Angeles",
    "KZNY": "New York", "KZAU": "Chicago", "KZMA": "Miami", "KZHU": "Houston", "KZBW": "Boston",
    "CZEG": "Edmonton", "CZVR": "Vancouver", "CZYZ": "Toronto", "CZUL": "Montreal", "CZQX": "Gander",
    "EGGX": "Shanwick", "EGTT": "London", "LFFF": "Paris", "EDVV": "Hannover", "EHAA": "Amsterdam",
    "LIRR": "Rome", "LECM": "Madrid", "YBBB": "Brisbane", "YMMM": "Melbourne", "NZZO": "Auckland Oceanic",
    "NFFF": "Nadi", "PHZH": "Honolulu", "NTTT": "Tahiti", "KZDC": "Washington", "KZFW": "Fort Worth",
    "LOVV": "Vienna", "LHCC": "Budapest", "LRBB": "Bucharest", "LBSR": "Sofia",
    "LTBB": "Istanbul", "LTAA": "Ankara", "UGGG": "Tbilisi", "UBBA": "Baku",
    "UATT": "Aktobe", "UZTR": "Tashkent", "UAII": "Shymkent", "UAAA": "Almaty",
    "ZLHW": "Lanzhou", "ZBPE": "Beijing",
    "EBUR": "Brussels", "EDUU": "Rhein", "EDYY": "Maastricht", "LKAA": "Praha", "LZBB": "Bratislava"
};

const getLocalTimeZone = (icao) => {
    if (!icao) return "UTC";
    if (icao.startsWith("RJ") || icao.startsWith("RO")) return "Asia/Tokyo";
    if (icao.startsWith("Z")) return "Asia/Shanghai";
    if (icao.startsWith("RC")) return "Asia/Taipei";
    if (icao.startsWith("RK")) return "Asia/Seoul";
    if (icao.startsWith("RP")) return "Asia/Manila";
    if (icao.startsWith("VV")) return "Asia/Ho_Chi_Minh";
    if (icao.startsWith("VT")) return "Asia/Bangkok";
    if (icao.startsWith("WM")) return "Asia/Kuala_Lumpur";
    if (icao.startsWith("WI")) return "Asia/Jakarta"; 
    if (icao.startsWith("VI") || icao.startsWith("VA") || icao.startsWith("VO")) return "Asia/Kolkata";
    if (icao.startsWith("VY")) return "Asia/Yangon";
    if (icao.startsWith("VD")) return "Asia/Phnom_Penh";
    if (icao.startsWith("EG")) return "Europe/London";
    if (icao.startsWith("LF")) return "Europe/Paris";
    if (icao.startsWith("ED")) return "Europe/Berlin";
    if (icao.startsWith("LI")) return "Europe/Rome";
    if (icao.startsWith("LO")) return "Europe/Vienna";
    if (icao.startsWith("EB")) return "Europe/Brussels";
    if (icao.startsWith("ES")) return "Europe/Stockholm";
    if (icao.startsWith("LT")) return "Europe/Istanbul";
    
    return ICAO_TZ[icao] || "UTC";
};

const timeToMinutes = (timeStr) => {
  if (!timeStr || timeStr.length < 4) return null;
  const hours = parseInt(timeStr.substring(0, 2), 10);
  const minutes = parseInt(timeStr.substring(2, 4), 10);
  if (isNaN(hours) || isNaN(minutes)) return null;
  return hours * 60 + minutes;
};

const minutesToTime = (totalMinutes) => {
  if (totalMinutes === null || isNaN(totalMinutes)) return "";
  let hours = Math.floor(totalMinutes / 60);
  let minutes = Math.floor(totalMinutes % 60);
  if (hours < 0) hours += 24;
  hours = hours % 24;
  if (minutes < 0) {
      minutes += 60;
      hours = (hours - 1 + 24) % 24;
  }
  return `${hours.toString().padStart(2, '0')}${minutes.toString().padStart(2, '0')}`;
};

const formatTimePlus = (mins) => {
  if (mins === null || isNaN(mins)) return "";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h.toString().padStart(2, '0')}+${m.toString().padStart(2, '0')}`;
};

const formatTimeDiff = (diffMins) => {
  if (diffMins === null || isNaN(diffMins)) return "";
  if (diffMins > 0) return `+${diffMins}`;
  if (diffMins < 0) return `${diffMins}`;
  return "±0";
};

const interpolateAlt = (weight, tableData, is15g, isaDev) => {
  if (!tableData || tableData.length === 0) return "---";
  let lower = tableData[0]; let upper = tableData[tableData.length - 1];
  if (weight <= lower[0]) { upper = tableData[1] || tableData[0]; } 
  else if (weight >= upper[0]) { lower = tableData[tableData.length - 2] || upper; } 
  else { for (let i = 0; i < tableData.length - 1; i++) { if (weight >= tableData[i][0] && weight <= tableData[i+1][0]) { lower = tableData[i]; upper = tableData[i+1]; break; } } }
  
  const ratio = (upper[0] - lower[0]) === 0 ? 0 : (weight - lower[0]) / (upper[0] - lower[0]);
  const buffetIndex = is15g ? 3 : 2;
  const buffetAlt = lower[buffetIndex] + ratio * (upper[buffetIndex] - lower[buffetIndex]);
  const thrust10 = lower[4] + ratio * (upper[4] - lower[4]); const thrust15 = lower[5] + ratio * (upper[5] - lower[5]); const thrust20 = lower[6] + ratio * (upper[6] - lower[6]);
  
  let thrustAlt = thrust10;
  const currentIsa = isaDev || 0;
  if (currentIsa <= 10) { thrustAlt = thrust10 + ((currentIsa - 10) / 5) * (thrust15 - thrust10); thrustAlt = Math.min(thrustAlt, 43100); } 
  else if (currentIsa <= 15) { thrustAlt = thrust10 + ((currentIsa - 10) / 5) * (thrust15 - thrust10); } 
  else if (currentIsa <= 20) { thrustAlt = thrust15 + ((currentIsa - 15) / 5) * (thrust20 - thrust15); } 
  else { thrustAlt = thrust20 + ((currentIsa - 20) / 5) * (thrust20 - thrust15); thrustAlt = Math.max(thrustAlt, 10000); }
  
  const maxAlt = Math.min(buffetAlt, thrustAlt);
  return `FL${Math.round(maxAlt / 100)}`;
};

const getDistanceNM = (lat1, lon1, lat2, lon2) => {
    const R = 3440.065; 
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
        Math.sin(dLat/2) * Math.sin(dLat/2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
        Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
};

const parseCoordString = (coordStr) => {
    if (!coordStr) return null;
    
    const explicitMatch = coordStr.match(/^([NS])(\d{2})(\d{3})([EW])(\d{3})(\d{3})$/i);
    if (explicitMatch) {
        let lat = parseInt(explicitMatch[2], 10) + parseInt(explicitMatch[3], 10) / 600;
        if (explicitMatch[1].toUpperCase() === 'S') lat = -lat;
        let lon = parseInt(explicitMatch[5], 10) + parseInt(explicitMatch[6], 10) / 600;
        if (explicitMatch[4].toUpperCase() === 'W') lon = -lon;
        return { lat, lon };
    }
    
    const arincMatch = coordStr.match(/^(\d{2})([NSWE])(\d{2})$/i);
    if (arincMatch) {
        let latVal = parseInt(arincMatch[1], 10);
        let lonVal = parseInt(arincMatch[3], 10);
        let lat, lon;
        const hemi = arincMatch[2].toUpperCase();
        
        switch (hemi) {
            case 'N': lat = latVal; lon = -lonVal; break;
            case 'E': lat = latVal; lon = lonVal; break;  
            case 'S': lat = -latVal; lon = lonVal; break; 
            case 'W': lat = -latVal; lon = -lonVal; break; 
            default: return null;
        }
        
        if (hemi === 'N' || hemi === 'W') {
            if (lonVal < 100 && lon < 0 && hemi === 'N') {
               lon -= 100;
            }
        }
        return { lat, lon };
    }

    const rawMatch = coordStr.match(/^(\d{2})(\d{3})([NSWE])(\d{3})(\d{3})$/i);
    if (rawMatch) {
        let lat = parseInt(rawMatch[1], 10) + parseInt(rawMatch[2], 10) / 600;
        let lon = parseInt(rawMatch[4], 10) + parseInt(rawMatch[5], 10) / 600;
        const lonDir = rawMatch[3].toUpperCase();
        if (lonDir === 'W') lon = -lon;
        return { lat, lon };
    }

    const fullLatLonMatch = coordStr.match(/^([NS])(\d{2})(\d{3})([EW])(\d{3})(\d{3})$/i);
    if (fullLatLonMatch) {
        let lat = parseInt(fullLatLonMatch[2], 10) + parseInt(fullLatLonMatch[3], 10) / 600;
        if (fullLatLonMatch[1].toUpperCase() === 'S') lat = -lat;
        
        let lon = parseInt(fullLatLonMatch[5], 10) + parseInt(fullLatLonMatch[6], 10) / 600;
        if (fullLatLonMatch[4].toUpperCase() === 'W') lon = -lon;
        
        return { lat, lon };
    }
    
    return null;
};

const findNearestAirports = (wpName, wpLatLon, acType) => {
    let coords = parseCoordString(wpLatLon || wpName);
    if (!coords && ICAO_COORDS[wpName]) {
        coords = ICAO_COORDS[wpName];
    }
    
    if (!coords) return [];

    const targetAirportsList = ADEQUATE_AIRPORTS[acType];
    if (!targetAirportsList || targetAirportsList.length === 0) return [];

    const distances = targetAirportsList.map(icao => {
        const aptData = ICAO_COORDS[icao];
        if (!aptData) return null;
        const dist = getDistanceNM(coords.lat, coords.lon, aptData.lat, aptData.lon);
        return { icao, dist, name: aptData.name };
    }).filter(item => item !== null);

    distances.sort((a, b) => a.dist - b.dist);
    return distances.slice(0, 2);
};

const SYNC_HEADER = "7PT|";
const packData = (data) => {
    const parts = [];
    for (const [wp, v] of Object.entries(data)) {
        if (v.ato || v.afob || v.actAlt || v.actTmp || v.actWind || v.memo) {
            const alt = v.actAlt ? v.actAlt.replace('FL', '') : '';
            const wind = v.actWind ? v.actWind.replace('/', '') : '';
            parts.push(`${wp},${v.ato||''},${v.afob||''},${alt},${v.actTmp||''},${wind},${encodeURIComponent(v.memo||'')}`);
        }
    }
    return parts.length > 0 ? SYNC_HEADER + parts.join('|') : "";
};

const unpackData = (str) => {
    if (!str || !str.startsWith(SYNC_HEADER)) return null;
    const content = str.substring(SYNC_HEADER.length);
    if (!content) return {};
    const res = {};
    content.split('|').forEach(row => {
        const [wp, ato, afob, actAlt, actTmp, actWind, encodedMemo] = row.split(',');
        if (wp) {
            const restoredAlt = actAlt ? (actAlt.startsWith('FL') ? actAlt : `FL${actAlt}`) : '';
            const restoredWind = actWind ? (actWind.length === 6 ? `${actWind.substring(0,3)}/${actWind.substring(3)}` : actWind) : '';
            res[wp] = { ato: ato||'', afob: afob||'', actAlt: restoredAlt, actTmp: actTmp||'', actWind: restoredWind, memo: decodeURIComponent(encodedMemo||'') };
        }
    });
    return res;
};

const SyncModal = ({ isOpen, onClose, actuals, onSync, showMessage }) => {
    const [activeTab, setActiveTab] = useState('export');
    const [isScanning, setIsScanning] = useState(false);
    const canvasRef = useRef(null);
    const fileInputRef = useRef(null);

    useEffect(() => {
        if (isOpen && activeTab === 'export' && canvasRef.current) {
            // ▼ ローカル生成 (2026-11-15 fixed-v11): 従来は QRious を CDN から読んでいたため
            //    機内 (オフライン) ではスクリプトが取得できず QR が真っ白になっていた。
            //    同フォルダの qrcode.js (レベルL・バイトモード) で端末内生成する。
            const dataStr = packData(actuals);
            const valueToEncode = dataStr || "7PT|NODATA";
            try {
                renderQRCode(canvasRef.current, valueToEncode, { size: 400, padding: 20, background: 'white', foreground: 'black' });
            } catch (err) {
                console.error(err);
                showMessage("QRコードを作成できませんでした（データが大きすぎます）。");
            }
        }
    }, [isOpen, activeTab, actuals]);

    const handleFileUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        setIsScanning(true);
        const scan = () => {
            const reader = new FileReader();
            reader.onload = (event) => {
                const img = new Image();
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    const context = canvas.getContext('2d', { willReadFrequently: true });
                    const tryScan = (targetSize) => {
                        let w = img.width, h = img.height;
                        if (w > h) { if (w > targetSize) { h *= targetSize / w; w = targetSize; } } 
                        else { if (h > targetSize) { w *= targetSize / h; h = targetSize; } }
                        canvas.width = w; canvas.height = h;
                        context.fillStyle = "white"; context.fillRect(0, 0, w, h);
                        context.drawImage(img, 0, 0, w, h);
                        const imgData = context.getImageData(0, 0, w, h);
                        return jsQR(imgData.data, imgData.width, imgData.height, { inversionAttempts: "attemptBoth" });
                    };
                    try {
                        let code = tryScan(1200) || tryScan(800) || tryScan(500);
                        if (code) {
                            setIsScanning(false);
                            const parsedData = unpackData(code.data);
                            if (parsedData && Object.keys(parsedData).length > 0) {
                                onSync(parsedData); onClose(); showMessage("データを同期しました！");
                            } else { showMessage("QRコードは読み取れましたが、データが空か形式が違います。"); }
                        } else {
                            setIsScanning(false); showMessage("QRコードを検出できませんでした。撮り直してください。");
                        }
                    } catch (err) { console.error(err); setIsScanning(false); showMessage("解析中にエラーが発生しました。"); }
                };
                img.src = event.target.result;
            };
            reader.readAsDataURL(file);
            e.target.value = '';
        };
        // 読取側もベンダー化した jsqr.js を使用 (CDN 読込は廃止) (2026-11-15 fixed-v11)
        scan();
    };

    if (!isOpen) return null;
    return (
        <div className="fixed inset-0 bg-black/90 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="bg-slate-800 border border-slate-600 rounded-xl max-w-md w-full shadow-2xl flex flex-col overflow-hidden">
                <div className="flex border-b border-slate-700">
                    <button className={`flex-1 py-4 text-sm font-bold ${activeTab === 'export' ? 'bg-blue-600 text-white' : 'text-slate-400 bg-slate-700'}`} onClick={() => setActiveTab('export')}>QRを表示 (送る)</button>
                    <button className={`flex-1 py-4 text-sm font-bold ${activeTab === 'import' ? 'bg-blue-600 text-white' : 'text-slate-400 bg-slate-700'}`} onClick={() => setActiveTab('import')}>カメラで読む (受ける)</button>
                </div>
                <div className="p-6 flex-1 min-h-[420px] flex flex-col items-center justify-center">
                    {activeTab === 'export' ? (
                        <div className="flex flex-col items-center w-full">
                            <div className="bg-white p-4 rounded-xl mb-6 shadow-[0_0_30px_rgba(255,255,255,0.15)]"><canvas ref={canvasRef}></canvas></div>
                            <p className="text-slate-300 text-sm text-center">相手の端末にこのQRコードを見せてください。</p>
                        </div>
                    ) : (
                        <div className="flex flex-col items-center w-full space-y-8">
                            <div className="text-center space-y-3">
                                <h3 className="text-xl font-bold text-blue-400">相手のQRコードを撮影する</h3>
                            </div>
                            <input type="file" accept="image/*" capture="environment" onChange={handleFileUpload} ref={fileInputRef} className="hidden" />
                            <button onClick={() => fileInputRef.current.click()} disabled={isScanning} className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 text-white font-bold py-6 rounded-xl shadow-lg flex items-center justify-center space-x-3 transition-transform active:scale-95">
                                {isScanning ? <span>解析中...</span> : <span>写真を撮って読み取る</span>}
                            </button>
                        </div>
                    )}
                </div>
                <div className="p-4 border-t border-slate-700 bg-slate-900 flex justify-end">
                    <button onClick={onClose} className="w-full py-3 bg-slate-700 hover:bg-slate-600 rounded-lg font-bold text-slate-200 transition-colors">閉じる (CLOSE)</button>
                </div>
            </div>
        </div>
    );
};

const DistCheckModal = ({ isOpen, onClose, flightData, depIcao, destIcao }) => {
    const segments = useMemo(() => {
        const segs = [];
        let accumulatedDist = 0;
        let lastBoundaryWp = null;

        // ▼ DIST CHECK の区切り（チェックポイント）の決定（v7）
        //    対象は「緯度経度Waypointを含むLEG」。区切りになるのは次の2種類のみ。
        //      (a) 緯度経度Waypoint（名前が座標形式のもの全て）
        //      (b) 緯度経度Waypointの直前・直後に隣接する通常のWaypoint（例: JUJXI / RATSU）
        //    ETP・EEP・EXP・TOC・TOD 等の挿入ポイントとオフ経路行は、緯度経度Waypointに
        //    隣接していても絶対に区切りにせず、距離の累積にだけ使う
        //    （例: 71N60 → ETP → 7020N はETPで割らず、合計距離で1区間にする）。
        //    出発/到着空港の行も同様に絶対に区切りにしない（詳細は下の v8 の注記）。
        //    緯度経度Waypointの判定はWaypoint名のパターンでのみ行う。
        //    （wp.latLon はCFPに印刷された座標でパーサが全行に付与するため、
        //      条件に含めると全行が対象になり、全LEGが表示されてしまう）
        const isExcludeWp = (wp) => wp.isOffRoute || /^(TOC|TOD|CLM|DEC|WPT|EEP\d*|ETP\d*|EXP\d*)$/i.test(wp.wp);
        const isLatLonWp = (wp) => /^\d{2}[A-Z]\d{2}$|^\d{4}[A-Z]$|^\d{2}[NS]\d{2}[EW]$|^(\d{2})(\d{3})([NSWE])(\d{3})(\d{3})$/i.test(wp.wp);
        // ▼ 空港行は絶対に区切りにしない（v8）
        //    CFPの改ページ位置では座標行が重複印刷され、間のページ見出し
        //    「ANA0215//14 RJTT - LFPG …」の空港コードを名前として拾った
        //    ダブり行（dist=0）がプラン中に混入する。その行が緯度経度Waypointに
        //    隣接すると隣接ルールで区切りに昇格し、「7740N → RJTT: 0 NM」のような
        //    偽の区間が出てしまうため、出発/到着空港の行はETP等と同様に
        //    距離の累積だけに使う（隣接判定の対象からも外す）。
        //    到着空港はプランの最終行でもあるため、そちらも予備として含める。
        const airportNames = new Set([depIcao, destIcao, flightData.length > 0 ? flightData[flightData.length - 1].wp : null].filter(Boolean));
        const isAirportWp = (wp) => airportNames.has(wp.wp);
        const isCoordWp = (wp) => !!wp && !isExcludeWp(wp) && !isAirportWp(wp) && isLatLonWp(wp);
        // ▼ v11: 隣接判定で挿入ポイントを読み飛ばす。
        //    従来は直前・直後の行だけを見ていたため、座標Waypointの直後に ETP/EXP 等が
        //    入ると、その先の通常Waypoint (例: ANA8402 の 50N40 → EXP2 → PRETY) が
        //    区切りになれず、最後の区間が表示されなかった。挿入ポイントは「区切りに
        //    しない・距離だけ累積」という本来の仕様どおり、判定でも透明に扱う。
        //    ただし空港行は読み飛ばさない (そこで走査を止める) ため、空港をまたいだ
        //    区間は作られない。通常行に当たった時点で止まるので、座標Waypointから
        //    見て最初の通常Waypointだけが新たに区切りになる (その先は広がらない)。
        const scanBeyondInserted = (idx, dir) => {
            for (let j = idx + dir; j >= 0 && j < flightData.length; j += dir) {
                if (isExcludeWp(flightData[j])) continue;
                return j;
            }
            return -1;
        };
        const checkpointFlags = flightData.map((wp, idx) => {
            if (isExcludeWp(wp) || isAirportWp(wp)) return false;
            if (isLatLonWp(wp)) return true;
            const prevIdx = scanBeyondInserted(idx, -1);
            if (prevIdx >= 0 && isCoordWp(flightData[prevIdx])) return true;
            const nextIdx = scanBeyondInserted(idx, +1);
            if (nextIdx >= 0 && isCoordWp(flightData[nextIdx])) return true;
            return false;
        });

        for (let i = 0; i < flightData.length; i++) {
            const wp = flightData[i];
            
            if (i > 0 && wp.dist !== undefined && !isNaN(wp.dist)) {
                accumulatedDist += wp.dist;
            }

            // 除外Waypointは区切りにならず、距離の累積だけが進む
            if (!checkpointFlags[i]) {
                continue;
            }

            if (lastBoundaryWp) {
                segs.push({
                    from: lastBoundaryWp.wp,
                    to: wp.wp,
                    dist: accumulatedDist
                });
            }

            lastBoundaryWp = wp;
            accumulatedDist = 0;
        }
        return segs;
    }, [flightData, depIcao, destIcao]);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="bg-slate-800 border border-slate-600 rounded-xl p-4 max-w-md w-full shadow-2xl flex flex-col max-h-[80vh]">
                <div className="flex justify-between items-center mb-4 border-b border-slate-700 pb-2">
                    <h3 className="text-white font-bold flex items-center gap-2"><SafeIcon name="Ruler" className="w-5 h-5 text-sky-400" /> DIST CHECK</h3>
                    <button onClick={onClose} className="text-slate-400 hover:text-white font-bold text-2xl leading-none">&times;</button>
                </div>
                
                <div className="overflow-y-auto custom-scrollbar flex-1 pr-1 bg-slate-900/50 rounded-lg border border-slate-700">
                    {segments.length === 0 ? (
                        <div className="text-slate-500 py-10 text-center font-bold text-sm">緯度経度のWaypointが見つかりません</div>
                    ) : (
                        <table className="w-full text-left border-collapse">
                            <thead className="sticky top-0 bg-slate-800 border-b border-slate-600 z-10 shadow-sm">
                                <tr className="text-slate-400 text-xs tracking-wider">
                                    <th className="py-2.5 px-3">FROM</th>
                                    <th className="py-2.5 px-3 text-center"></th>
                                    <th className="py-2.5 px-3">TO</th>
                                    <th className="py-2.5 px-3 text-right">DISTANCE</th>
                                </tr>
                            </thead>
                            <tbody>
                                {segments.map((seg, idx) => (
                                    <tr key={idx} className="border-b border-slate-700/50 hover:bg-slate-700/50 text-slate-200 font-mono text-sm transition-colors">
                                        <td className="py-3 px-3 font-bold text-sky-200">{seg.from}</td>
                                        <td className="py-3 px-3 text-center text-slate-500">→</td>
                                        <td className="py-3 px-3 font-bold text-sky-200">{seg.to}</td>
                                        <td className="py-3 px-3 text-right font-black text-sky-400 text-base">{seg.dist} <span className="text-[10px] text-slate-500 font-bold ml-0.5 tracking-tighter">NM</span></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
                <div className="mt-4 flex justify-end pt-2">
                    <button onClick={onClose} className="px-6 py-2.5 bg-slate-700 hover:bg-slate-600 text-white rounded-lg font-bold transition-colors shadow-sm w-full">CLOSE</button>
                </div>
            </div>
        </div>
    );
};

const GraphModal = ({ isOpen, onClose, flightData }) => {
    if (!isOpen) return null;
    
    const validPoints = flightData.filter(d => 
        (d.ato && d.timeDiffStr !== '') || 
        (d.afob && d.fuelDiff !== null && d.fuelDiff !== undefined)
    );
    
    const width = 800;
    const height = 300;
    const paddingX = 60;
    const paddingY = 40;

    const timeDiffs = validPoints.map(p => Math.abs(parseInt(p.timeDiffStr) || 0)).filter(v => v > 0);
    const fuelDiffs = validPoints.map(p => Math.abs(p.fuelDiff || 0)).filter(v => v > 0);
    
    const maxT = Math.max(...timeDiffs, 5);
    const maxF = Math.max(...fuelDiffs, 2);

    const getX = (index) => paddingX + (index * ((width - paddingX * 2) / Math.max(validPoints.length - 1, 1)));
    const getY_T = (val) => (height / 2) - (val / maxT) * ((height - paddingY * 2) / 2);
    const getY_F = (val) => (height / 2) - (val / maxF) * ((height - paddingY * 2) / 2);

    const pointsT = validPoints
        .map((pt, i) => (pt.ato && pt.timeDiffStr !== '') ? `${getX(i)},${getY_T(parseInt(pt.timeDiffStr)||0)}` : null)
        .filter(Boolean)
        .join(' ');
        
    const pointsF = validPoints
        .map((pt, i) => (pt.afob && pt.fuelDiff !== null && pt.fuelDiff !== undefined) ? `${getX(i)},${getY_F(pt.fuelDiff||0)}` : null)
        .filter(Boolean)
        .join(' ');

    return (
        <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="bg-slate-800 border border-slate-600 rounded-xl p-4 max-w-4xl w-full shadow-2xl flex flex-col items-center">
                <div className="w-full flex justify-between items-center mb-4 border-b border-slate-700 pb-2">
                    <h3 className="text-white font-bold">Trend Graph (TIME & FUEL)</h3>
                    <button onClick={onClose} className="text-slate-400 hover:text-white font-bold text-xl leading-none">&times;</button>
                </div>
                
                <div className="w-full bg-slate-900 rounded-lg p-4 min-h-[300px] flex items-center justify-center relative border border-slate-700 overflow-x-auto hide-scrollbar">
                    {validPoints.length === 0 ? (
                        <div className="text-slate-500 py-10">Data not available</div>
                    ) : (
                        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="w-full h-auto min-w-[600px] select-none">
                            <line x1={paddingX} y1={height/2} x2={width - paddingX} y2={height/2} stroke="#475569" strokeWidth="2" strokeDasharray="5,5" />
                            
                            {pointsT && <polyline fill="none" stroke="#38bdf8" strokeWidth="3" points={pointsT} />}
                            {pointsF && <polyline fill="none" stroke="#34d399" strokeWidth="3" points={pointsF} />}

                            {validPoints.map((pt, i) => {
                                const cx = getX(i);
                                const hasTime = pt.ato && pt.timeDiffStr !== '';
                                const hasFuel = pt.afob && pt.fuelDiff !== null && pt.fuelDiff !== undefined;
                                
                                const tVal = parseInt(pt.timeDiffStr)||0;
                                const fVal = pt.fuelDiff||0;
                                const cyT = getY_T(tVal);
                                const cyF = getY_F(fVal);
                                
                                return (
                                    <g key={i}>
                                        <line x1={cx} y1={paddingY} x2={cx} y2={height - paddingY} stroke="#334155" strokeWidth="1" strokeDasharray="3,3" />
                                        
                                        {hasTime && (
                                            <>
                                                <circle cx={cx} cy={cyT} r="5" fill="#38bdf8" />
                                                <text x={cx} y={cyT - 10} fill="#38bdf8" fontSize="12" textAnchor="middle" fontWeight="bold">{tVal > 0 ? '+'+tVal : tVal}</text>
                                            </>
                                        )}

                                        {hasFuel && (
                                            <>
                                                <circle cx={cx} cy={cyF} r="5" fill="#34d399" />
                                                <text x={cx} y={cyF + 20} fill="#34d399" fontSize="12" textAnchor="middle" fontWeight="bold">{fVal > 0 ? '+'+fVal.toFixed(1) : fVal.toFixed(1)}</text>
                                            </>
                                        )}
                                        
                                        <text x={cx} y={height - 10} fill="#94a3b8" fontSize="11" textAnchor="middle" transform={`rotate(-30 ${cx},${height - 10})`} fontWeight="bold">{pt.wp}</text>
                                    </g>
                                );
                            })}
                        </svg>
                    )}
                </div>
                
                <div className="w-full flex justify-center mt-4 text-sm text-slate-400 px-4">
                    <div className="flex gap-6 font-bold">
                        <span className="flex items-center gap-2"><div className="w-4 h-1 bg-sky-400 rounded-full"></div> Time Diff (Mins)</span>
                        <span className="flex items-center gap-2"><div className="w-4 h-1 bg-emerald-400 rounded-full"></div> Fuel Diff (kLbs)</span>
                    </div>
                </div>
            </div>
        </div>
    );
};

const MemoModal = ({ isOpen, initialMemo, wpName, onClose, onSave }) => {
    const [text, setText] = useState("");
    useEffect(() => { if (isOpen) setText(initialMemo || ""); }, [isOpen, initialMemo]);

    if (!isOpen) return null;
    return (
        <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="bg-slate-800 border border-slate-600 rounded-xl p-4 max-w-sm w-full shadow-2xl flex flex-col">
                <h3 className="text-white font-bold mb-2">Memo - {wpName}</h3>
                <textarea 
                    value={text} 
                    onChange={e => setText(e.target.value)} 
                    inputMode="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    lang="en"
                    className="w-full h-32 bg-slate-900 border border-slate-600 rounded-lg p-2 text-white focus:outline-none focus:border-blue-500 mb-4 resize-none font-mono"
                    placeholder="Enter notes here..."
                ></textarea>
                <div className="flex justify-end gap-2">
                    <button onClick={onClose} className="px-4 py-2 bg-slate-700 text-white rounded font-bold">Cancel</button>
                    <button onClick={() => { onSave(text); onClose(); }} className="px-4 py-2 bg-blue-600 text-white rounded font-bold">Save</button>
                </div>
            </div>
        </div>
    );
};

const WpAlertModal = ({ wpName, onClose }) => {
    if (!wpName) return null;
    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="bg-rose-950 border-2 border-rose-500 rounded-2xl p-6 sm:p-8 max-w-sm w-full shadow-[0_0_40px_rgba(244,63,94,0.4)] flex flex-col items-center text-center animate-in zoom-in duration-300">
                <div className="bg-rose-500 p-4 rounded-full mb-4 animate-pulse shadow-lg">
                    <SafeIcon name="BellRing" className="w-10 h-10 text-white" />
                </div>
                <h2 className="text-3xl sm:text-4xl font-black text-white mb-2 tracking-widest">{wpName}</h2>
                <div className="w-16 h-1 bg-rose-500 rounded-full mb-4"></div>
                <p className="text-rose-200 font-bold mb-8 text-sm sm:text-base leading-relaxed">
                    通過予定時刻になりました。<br/>位置通報(POS REP)等を確認してください。
                </p>
                <button onClick={onClose} className="w-full py-4 bg-white hover:bg-slate-200 text-rose-950 rounded-xl font-black text-xl shadow-xl active:scale-95 transition-all flex items-center justify-center gap-2">
                    <SafeIcon name="CheckCircle2" className="w-6 h-6" /> 確認 (ACK)
                </button>
            </div>
        </div>
    );
};

const TimerSuggestModal = ({ data, onClose }) => {
    const [timeLeft, setTimeLeft] = useState(null);

    useEffect(() => {
        if (!data || !data.targetEtoMs) return;
        const tick = () => {
            let diff = data.targetEtoMs - Date.now();
            if (diff <= 0) {
                setTimeLeft({ h: 0, m: 0, s: 0, text: "00:00:00" });
                return;
            }
            const totalSec = Math.floor(diff / 1000);
            const h = Math.floor(totalSec / 3600);
            const m = Math.floor((totalSec % 3600) / 60);
            const s = totalSec % 60;
            const hh = h.toString().padStart(2, '0');
            const mm = m.toString().padStart(2, '0');
            const ss = s.toString().padStart(2, '0');
            setTimeLeft({ h, m, s, text: h > 0 ? `${hh}:${mm}:${ss}` : `${mm}:${ss}` });
        };
        tick();
        const timerId = setInterval(tick, 1000);
        return () => clearInterval(timerId);
    }, [data]);

    if (!data) return null;
    
    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="bg-slate-800 border-2 border-slate-600 rounded-2xl p-6 sm:p-8 max-w-sm w-full shadow-2xl flex flex-col items-center text-center animate-in zoom-in duration-300">
                <div className="bg-sky-500/20 p-4 rounded-full mb-4 border border-sky-500/50">
                    <SafeIcon name="Timer" className="w-10 h-10 text-sky-400" />
                </div>
                <h2 className="text-2xl font-black text-white mb-2 tracking-widest">{data.wpName} ETO</h2>
                <div className="text-slate-300 font-bold mb-6 text-sm w-full">
                    通過予定まで残り
                    <div className="text-amber-400 text-4xl sm:text-5xl font-mono font-black my-3 tracking-widest drop-shadow-md">
                        {timeLeft ? timeLeft.text : "--:--"}
                    </div>
                    {timeLeft && (
                        <div className="text-amber-300 text-xs font-bold mb-3 opacity-80">
                            ({timeLeft.h}時間 {timeLeft.m}分 {timeLeft.s}秒)
                        </div>
                    )}
                    <span className="text-xs opacity-80 block mt-2">iPadの時計アプリでタイマーをセットしてください。</span>
                    
                    <div className="mt-4 p-3 bg-slate-900/50 border border-slate-700 rounded-lg text-left">
                        <span className="text-xs text-sky-300 block mb-1">■ 画面を開いたままにする場合</span>
                        <span className="text-[10px] text-slate-300 block mb-3">時間到達時にこのアプリが自動でお知らせします。</span>
                        
                        <span className="text-xs text-amber-300 block mb-1">■ 他のアプリを開く・スリープする場合</span>
                        <span className="text-[10px] text-slate-300 block">通知が鳴らないため、iPadの時計アプリ等でタイマーを併用してください。</span>
                    </div>
                </div>
                <div className="flex flex-col gap-3 w-full">
                    <button onClick={onClose} className="w-full py-3 bg-sky-600 hover:bg-sky-500 text-white rounded-xl font-bold transition-colors shadow-lg">
                        確認して閉じる
                    </button>
                </div>
            </div>
        </div>
    );
};

// SKEW-T ページとプラン行の対応付け (2026-11-15 fixed-v10 で空港名ページの扱いを修正)
// pages: App が生成順に保持する { name, etoLabel, kind, image, ctme?, cumDist?, rowIndex? } 配列。
// rows: calculatedData.flightData (プラン表示行)。
// 戻り値: { pageToRow: ページindex→行index (対応なしは -1), rowToPage: 行index→ページindex }
// - アンカー付きページ (rowIndex を持つ = 「+」で追加生成したページ): 押された
//   行へ最優先で対応づける (同名行が複数あっても押した行が確実に点灯する)。
// - 出発空港 (kind 'departure'): 先頭行が同名の場合だけ行に紐づける。プラン
//   中ほどの同名行は CFP 改ページ由来のダブり行 (名前だけ空港コード) のこと
//   があるため本物とみなさず、帯ボタンに回す。
// - 到着空港 (kind 'arrival'): 末尾行が同名の場合だけ行に紐づける。それ以外は帯ボタンに回す。
// - エンルート (kind 'waypoint'): 生成順 = プラン順なので出現順に同名行へ
//   対応づける (同名の重複にも強い)。ただし名前が出発/到着空港コードと一致
//   するページは対象から外す。改ページのダブり行は座標を持つためバッチ選定
//   が通常地点として拾って空港名のページを作ることがあり (ANA0215 14日便で
//   RJTT 名のページが2枚できた)、それを行に付けると「ルート途中に空港の
//   SK が出る」誤表示になるため。外したページは帯ボタンにもならず、ビューア
//   の矢印移動でのみ辿れる。
const matchSkewtPagesToRows = (pages, rows, depIcao, destIcao) => {
    const pageList = Array.isArray(pages) ? pages : [];
    const rowList = Array.isArray(rows) ? rows : [];
    const pageToRow = new Array(pageList.length).fill(-1);
    const rowToPage = {};
    if (pageList.length === 0 || rowList.length === 0) return { pageToRow, rowToPage };
    const usedRows = new Set();
    // 0) アンカー付きページ (追加生成) を最優先で押された行へ
    pageList.forEach((page, pi) => {
        const ri = page ? page.rowIndex : undefined;
        if (Number.isInteger(ri) && ri >= 0 && ri < rowList.length && !usedRows.has(ri) && rowList[ri].wp === page.name) {
            pageToRow[pi] = ri; usedRows.add(ri);
        }
    });
    // 1) 出発/到着空港ページは先頭行/末尾行だけ
    pageList.forEach((page, pi) => {
        if (pageToRow[pi] >= 0) return;
        if (page.kind === 'departure') {
            if (rowList[0] && rowList[0].wp === page.name && !usedRows.has(0)) {
                pageToRow[pi] = 0; usedRows.add(0);
            }
        } else if (page.kind === 'arrival') {
            const li = rowList.length - 1;
            if (rowList[li] && rowList[li].wp === page.name && !usedRows.has(li)) {
                pageToRow[pi] = li; usedRows.add(li);
            }
        }
    });
    // 2) エンルートは出現順に同名行へ。空港名ページは対象外 (上記コメント参照)
    let cursor = 0;
    pageList.forEach((page, pi) => {
        if (page.kind !== 'waypoint' || pageToRow[pi] >= 0) return;
        if ((depIcao && page.name === depIcao) || (destIcao && page.name === destIcao)) return;
        for (let r = cursor; r < rowList.length; r++) {
            if (!usedRows.has(r) && rowList[r].wp === page.name) {
                pageToRow[pi] = r; usedRows.add(r); cursor = r + 1; break;
            }
        }
    });
    pageToRow.forEach((r, pi) => { if (r >= 0) rowToPage[r] = pi; });
    return { pageToRow, rowToPage };
};

// SKEW-T ビューア (2026-11-15 fixed-v9): App が保持する生成済みページ画像を
// そのまま表示する (再取得・再描画はしない)。◀ ▶ で全ページを生成順に移動でき、
// 端では矢印を無効化する。閉じるのは × と背景タップ。
// NIGHT のみ (2026-11-19 fixed-v20): データ量削減のため、App-20 以降は
// night テーマのページだけを生成・保存する (pages 自体が night 画像)。
// そのためテーマ切替は廃止し、ビューアは常に night 表示で固定する。
// 旧レコード (day の pages + nightPages の2列保存) が残っている場合は
// nightPages 側の画像を優先して表示する。localStorage の旧テーマ保存値
// ('7pt-skewt-theme') はもう読まない。
const SkewTViewerModal = ({ pages, nightPages, index, onClose, onNavigate }) => {
    if (!Array.isArray(pages) || pages.length === 0 || index === null || index === undefined || !pages[index]) return null;
    const page = pages[index];
    const nightPage = Array.isArray(nightPages) ? nightPages[index] : null;
    const imgSrc = (nightPage && nightPage.image) ? nightPage.image : page.image;
    const total = pages.length;
    const navBtnBase = "px-4 py-2 rounded-lg font-bold text-sm transition-colors shadow-sm";
    return (
        <div className="fixed inset-0 bg-black/85 z-[110] flex items-center justify-center p-2 sm:p-4 backdrop-blur-sm" onClick={onClose}>
            <div className="bg-slate-950 border-slate-800 border rounded-xl shadow-2xl flex flex-col max-h-[97vh]" onClick={(e) => e.stopPropagation()}>
                <div className="flex justify-between items-center px-3 py-2 border-b border-slate-800 gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                        <SafeIcon name="CloudRain" className="w-5 h-5 text-teal-400 shrink-0" />
                        <span className="text-white font-black font-mono truncate">{page.name}</span>
                        {page.etoLabel && <span className="text-slate-400 text-[11px] font-mono whitespace-nowrap">{page.etoLabel}</span>}
                        <span className="text-slate-500 text-[11px] font-mono whitespace-nowrap">{index + 1} / {total}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        <button onClick={onClose} className="text-slate-400 hover:text-white font-bold text-2xl leading-none px-1">&times;</button>
                    </div>
                </div>
                <div className="flex items-center justify-center bg-black p-1 overflow-hidden">
                    <img src={imgSrc} alt={`${page.name} SKEW-T`} draggable={false}
                        className="object-contain select-none"
                        style={{ maxHeight: 'calc(97vh - 118px)', maxWidth: 'min(96vw, 920px)' }} />
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2 border-t border-slate-800">
                    <button disabled={index <= 0} onClick={() => onNavigate(index - 1)}
                        className={`${navBtnBase} ${index <= 0 ? 'bg-slate-800 text-slate-600 cursor-not-allowed' : 'bg-slate-700 hover:bg-slate-600 text-white'}`}>◀ 前へ</button>
                    <span className="text-slate-400 text-[11px] font-mono truncate">{page.name}{page.etoLabel ? ` ・ ${page.etoLabel}` : ''}</span>
                    <button disabled={index >= total - 1} onClick={() => onNavigate(index + 1)}
                        className={`${navBtnBase} ${index >= total - 1 ? 'bg-slate-800 text-slate-600 cursor-not-allowed' : 'bg-slate-700 hover:bg-slate-600 text-white'}`}>次へ ▶</button>
                </div>
            </div>
        </div>
    );
};

// =========================================================================
// 気象庁「飛行場時系列予報 / 飛行場時系列情報」ビューア (2026-11-20 fixed-v24)
// - 画像URLは固定形式 (発行のたびに同URLが上書きされる):
//     Part1: https://www.data.jma.go.jp/airinfo/data/pict/taf/QMCD98_<ICAO>.png
//            (1時間刻み・約12時間、5空港のみ気温/気圧の行あり)
//     Part2: https://www.data.jma.go.jp/airinfo/data/pict/taf/QMCJ98_<ICAO>.png
//            (3時間刻み・その先約18時間、気温/気圧の行なし)
// - 対象は国内75空港のみ。2026-11-20 に国内129空港候補を全数 HEAD で確認し、
//   Part1 / Part2 とも HTTP 200 だった空港だけを下の集合に入れた
//   (対象外は全て 404。例: RJTH 八丈島、RJAW 硫黄島、RODN 嘉手納は対象外)。
// - 取得は <img src> 直指定ではなく fetch(cache:'no-store') → Blob URL。
//   サーバの Cache-Control は max-age=60 しかないが、発行直後の古い画像を
//   引かないよう毎回取り直す。CORS は Access-Control-Allow-Origin: * を確認済み。
// - オンライン前提の機能 (RDR と同じ位置づけ)。失敗時はエラー表示+再試行。
// =========================================================================
const JMA_TAF_AIRPORTS = new Set([
    'RJAA', 'RJAF', 'RJAH', 'RJBB', 'RJBD', 'RJBE', 'RJCB', 'RJCC', 'RJCH', 'RJCK',
    'RJCM', 'RJCN', 'RJCO', 'RJCW', 'RJDB', 'RJDC', 'RJDT', 'RJEB', 'RJEC', 'RJFC',
    'RJFE', 'RJFF', 'RJFG', 'RJFK', 'RJFM', 'RJFO', 'RJFR', 'RJFS', 'RJFT', 'RJFU',
    'RJGG', 'RJKA', 'RJKB', 'RJKI', 'RJKN', 'RJNF', 'RJNK', 'RJNS', 'RJNT', 'RJNW',
    'RJOA', 'RJOB', 'RJOC', 'RJOH', 'RJOI', 'RJOK', 'RJOM', 'RJOO', 'RJOR', 'RJOS',
    'RJOT', 'RJOW', 'RJOY', 'RJSA', 'RJSC', 'RJSF', 'RJSI', 'RJSK', 'RJSM', 'RJSN',
    'RJSR', 'RJSS', 'RJSY', 'RJTO', 'RJTT', 'ROAH', 'ROIG', 'ROKJ', 'ROMD', 'ROMY',
    'RORK', 'RORS', 'RORT', 'RORY', 'ROYN',
]);

const jmaTafUrl = (icao, part) =>
    `https://www.data.jma.go.jp/airinfo/data/pict/taf/${part === 2 ? 'QMCJ98' : 'QMCD98'}_${icao}.png`;

// 矢羽 (wind barb) アイコン。SafeIcon (lucide) には矢羽がないため inline SVG で描く。
// 軸の上端に長い羽と短い羽を付けた、気象庁の時系列図に出てくる記号そのものの形。
const WindBarbIcon = ({ className }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8"
        strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
        <circle cx="5.5" cy="18.5" r="1.4" fill="currentColor" stroke="none" />
        <path d="M6.8 17.2 L17 7" />
        <path d="M17 7 L22 7" />
        <path d="M14.4 9.6 L18.2 9.6" />
    </svg>
);

// =========================================================================
// WX ビューア (2026-11-21 fixed-v27): 時系列予報 + 断面図 + 大気平面図
// 旧 JmaTafViewerModal (fixed-v24) を拡張し、3タブ構成にした。
// - 時系列: 従来通り Part 1 / Part 2 を fetch でライブ取得。失敗時は
//   GET WX で保存した '7pt-wx' レコード (同一 identity のもの) があれば
//   保存分を表示する (オフライン対応)。
// - 断面図 (WANLC) / 平面図 (WANLF): 実況と予想を時刻順に並べた
//   フレーム送り。実況は data.jma.go.jp の maiji (毎時・HH:30頃公開、
//   保持約24時間)、予想は www3.metair.go.jp (初期時刻3時間刻み、
//   FT01〜10の1時間刻み)。フレーム構成は実況6枚 (最新=現在-35分を
//   時間切り捨て、過去6時間) + 予想6枚 (最新実況の次の時間から、
//   FT10まで) で、友人のアプリと同じ組み立て。
// - 画像は Cache Storage '7pt-wx-img' を先に引き、無ければ直接表示し
//   つつ裏でキャッシュへ入れる。metair は CORS ヘッダーが無いため
//   fetch では取り込めないが、no-cors の Cache Storage 経由なら保存と
//   再表示ができる (ブラウザ依存のため、失敗時は直接表示に落ちる)。
// - WANLF の高度は奇数 FL のみ (FL050〜450、2,000ft 刻み)。
// =========================================================================
const WX_ROUTES = [
    { type: '199', label: '全国' },
    { type: '101', label: '福岡-釧路' },
    { type: '102', label: '福岡-紋別' },
    { type: '103', label: '東京-稚内' },
    { type: '104', label: '東京-女満別' },
    { type: '105', label: '福岡-東京' },
    { type: '106', label: '鹿児島-東京' },
    { type: '107', label: '石垣-東京' },
    { type: '108', label: '与那国-高松' },
    { type: '109', label: '与那国-福岡' },
];
// 路線の端点 (自動選択用)。東京は RJAA も RJTT と同一視する。
const WX_ROUTE_ENDPOINTS = {
    '101': ['RJFF', 'RJCK'], '102': ['RJFF', 'RJEB'], '103': ['RJTT', 'RJCW'],
    '104': ['RJTT', 'RJCM'], '105': ['RJFF', 'RJTT'], '106': ['RJFK', 'RJTT'],
    '107': ['ROIG', 'RJTT'], '108': ['ROYN', 'RJOT'], '109': ['ROYN', 'RJFF'],
};
const WX_LONS = [
    { type: '150', lon: 145.0 }, { type: '151', lon: 142.5 }, { type: '152', lon: 140.0 },
    { type: '153', lon: 137.5 }, { type: '154', lon: 135.0 }, { type: '155', lon: 132.5 },
    { type: '156', lon: 130.0 }, { type: '157', lon: 127.5 }, { type: '158', lon: 125.0 },
    { type: '159', lon: 122.5 },
];
const WX_FL_CODES = [5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 27, 29, 31, 33, 35, 37, 39, 41, 43, 45];
const wxFlLabel = (code) => `FL${String(code * 10).padStart(3, '0')}`;

const wxPad2 = (n) => String(n).padStart(2, '0');
const wxHourStr = (ms) => {
    const d = new Date(ms);
    return `${d.getUTCFullYear()}${wxPad2(d.getUTCMonth() + 1)}${wxPad2(d.getUTCDate())}${wxPad2(d.getUTCHours())}`;
};
const wxValidLabel = (ms) => {
    const d = new Date(ms);
    return `${wxPad2(d.getUTCHours())}00Z (${wxPad2(d.getHours())}:${wxPad2(d.getMinutes())} JST)`;
};

// フレーム列の構築。kind: 'lc' = 断面 (code は路線/経度タイプ)、
// 'lf' = 平面 (code は FL コード数値)。戻り値は validMs 昇順。
const wxBuildFrames = (kind, code) => {
    const now = Date.now();
    const anlDate = new Date(now - 35 * 60000);
    anlDate.setUTCMinutes(0, 0, 0);
    const anlBase = anlDate.getTime();
    const frames = [];
    for (let d = 5; d >= 0; d--) {
        const t = anlBase - d * 3600000;
        const url = kind === 'lc'
            ? `https://www.data.jma.go.jp/airinfo/data/pict/maiji/WANLC${code}_RJTD_${wxHourStr(t)}0000.PNG`
            : `https://www.data.jma.go.jp/airinfo/data/pict/maiji/WANLF1${wxPad2(code)}_RJTD_${wxHourStr(t)}0000.PNG`;
        frames.push({ url, validMs: t, kind: 'anl', ft: null, label: wxValidLabel(t) });
    }
    const initDate = new Date(now - 95 * 60000);
    initDate.setUTCHours(Math.floor(initDate.getUTCHours() / 3) * 3, 0, 0, 0);
    const init = initDate.getTime();
    let startFt = Math.round((anlBase + 3600000 - init) / 3600000);
    if (startFt < 1) startFt = 1;
    const lastFt = Math.min(startFt + 5, 10);
    for (let ft = startFt; ft <= lastFt; ft++) {
        const t = init + ft * 3600000;
        const url = kind === 'lc'
            ? `https://www3.metair.go.jp/pict/anl/multi/cslfm/WANLC22${String(code).slice(-2)}-${wxPad2(ft)}_RJTD_${wxHourStr(init)}0000.png`
            : `https://www3.metair.go.jp/pict/anl/simpllfm/WANLFL2${wxPad2(code)}-${wxPad2(ft)}_RJTD_${wxHourStr(init)}0000.png`;
        frames.push({ url, validMs: t, kind: 'fcst', ft, label: wxValidLabel(t) });
    }
    frames.sort((a, b) => a.validMs - b.validMs);
    return frames;
};
// 既定の表示フレーム = 最初の予想フレーム (2026-11-21 fixed-v28 で変更:
// 実機確認で「最初に開くと実況だけ」との指摘があり、予想チャートを先に
// 見せる形にした)。予想が無い場合は最新の実況。
const wxDefaultFrameIndex = (frames) => {
    const fi = frames.findIndex((f) => f.kind === 'fcst');
    if (fi >= 0) return fi;
    let idx = 0;
    frames.forEach((f, i) => { if (f.kind === 'anl') idx = i; });
    return idx;
};

// ---- Cache Storage ('7pt-wx-img') ヘルパー -------------------------------
const WX_IMG_CACHE = '7pt-wx-img';
const wxCachePut = async (url) => {
    try {
        if (typeof caches === 'undefined') return;
        const cache = await caches.open(WX_IMG_CACHE);
        const hit = await cache.match(url);
        if (!hit) await cache.add(new Request(url, { mode: 'no-cors' }));
    } catch (e) { /* 保存できなくても表示は続ける */ }
};
const wxCacheGetObjectUrl = async (url) => {
    try {
        if (typeof caches === 'undefined') return null;
        const cache = await caches.open(WX_IMG_CACHE);
        const res = await cache.match(url);
        if (!res) return null;
        const blob = await res.blob();
        if (!blob || blob.size === 0) return null;
        return URL.createObjectURL(blob);
    } catch (e) { return null; }
};
const wxCacheDelete = async (url) => {
    try {
        if (typeof caches === 'undefined') return;
        const cache = await caches.open(WX_IMG_CACHE);
        await cache.delete(url);
    } catch (e) { /* noop */ }
};

// フレーム先読み (2026-11-21 fixed-v30): <img> として読み込むことで
// Service Worker の runtime cache (vite.config.updated3.js) に載せ、
// オフラインでも直接表示できるようにする。あわせて従来の Cache Storage
// にも入れる (対応ブラウザ向けの補助)。
const wxPreloadFrames = (frames) => {
    (frames || []).forEach((f) => {
        wxCachePut(f.url);
        try { const img = new Image(); img.src = f.url; } catch (e) { /* noop */ }
    });
};

// フレーム画像: GET WX の保存分 (dataURL) があればそれを最優先で表示し、
// 無ければ Cache Storage → 直接読み込みの順にフォールバックする
// (2026-11-21 fixed-v28: v27 の Cache Storage 主軸は実機で効かなかった)
const WxFrameImage = ({ frame, storedSrc }) => {
    const [src, setSrc] = useState(null);
    const [status, setStatus] = useState('loading'); // 'loading' | 'ok' | 'error'
    const [bump, setBump] = useState(0);
    useEffect(() => {
        let cancelled = false;
        let objUrl = null;
        setSrc(null);
        setStatus('loading');
        (async () => {
            if (storedSrc) { setSrc(storedSrc); setStatus('ok'); return; }
            if (bump > 0) await wxCacheDelete(frame.url);
            const cached = await wxCacheGetObjectUrl(frame.url);
            if (cancelled) { if (cached) URL.revokeObjectURL(cached); return; }
            if (cached) { objUrl = cached; setSrc(cached); setStatus('ok'); return; }
            setSrc(frame.url);
            wxCachePut(frame.url);
        })();
        return () => { cancelled = true; if (objUrl) URL.revokeObjectURL(objUrl); };
    }, [frame.url, bump, storedSrc]);
    if (status === 'error') {
        return (
            <div className="flex flex-col items-center gap-3 py-16 px-4 text-center">
                <div className="text-slate-300 font-bold text-sm">このフレームを取得できませんでした。オフラインで、まだ保存もされていない可能性があります。</div>
                <button onClick={() => setBump((b) => b + 1)} className="px-4 py-2 rounded-lg font-bold text-sm bg-slate-700 hover:bg-slate-600 text-white transition-colors shadow-sm">再試行</button>
            </div>
        );
    }
    return (
        <div className="relative w-full flex items-center justify-center">
            {status === 'loading' && <div className="text-slate-400 font-bold text-sm py-16">読み込み中…</div>}
            {src && (
                <img src={src} alt={frame.label} draggable={false}
                    onLoad={() => setStatus('ok')}
                    onError={() => { if (status !== 'ok') setStatus('error'); }}
                    className={`object-contain select-none w-full ${status === 'ok' ? '' : 'hidden'}`}
                    style={{ maxHeight: 'calc(97vh - 235px)' }} />
            )}
        </div>
    );
};

// フレーム送りパネル (断面・平面で共通)
const WxFramePanel = ({ frames, idx, onIdx, onReload, sourceNote, storedImgs }) => {
    const frame = frames[idx];
    if (!frame) return <div className="text-slate-400 font-bold text-sm py-16 text-center">フレームがありません</div>;
    const stepBtn = "px-3 py-1.5 rounded-lg font-bold text-sm bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:hover:bg-slate-800 text-slate-200 border border-slate-600 transition-colors shadow-sm flex items-center gap-0.5";
    return (
        <div className="flex flex-col">
            <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-800 flex-wrap">
                <button onClick={() => onIdx(Math.max(0, idx - 1))} disabled={idx <= 0} className={stepBtn}>
                    <SafeIcon name="ChevronLeft" className="w-4 h-4" />前
                </button>
                <button onClick={() => onIdx(Math.min(frames.length - 1, idx + 1))} disabled={idx >= frames.length - 1} className={stepBtn}>
                    次<SafeIcon name="ChevronRight" className="w-4 h-4" />
                </button>
                <span className="text-white font-black font-mono text-sm">{frame.label}</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-black ${frame.kind === 'anl' ? 'bg-sky-700 text-sky-100' : 'bg-amber-600 text-amber-50'}`}>
                    {frame.kind === 'anl' ? '実況' : `予想 FT${frame.ft}`}
                </span>
                <span className="text-slate-500 text-[11px] font-mono">{idx + 1}/{frames.length}</span>
                <button onClick={onReload} className="ml-auto px-3 py-1.5 rounded-lg font-bold text-xs sm:text-sm bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600 transition-colors shadow-sm flex items-center gap-1">
                    <SafeIcon name="RefreshCw" className="w-3.5 h-3.5" /> 再取得
                </button>
            </div>
            <div className="flex items-center justify-center bg-black p-1 overflow-hidden min-h-[200px]">
                <WxFrameImage key={frame.url} frame={frame} storedSrc={storedImgs ? storedImgs[frame.validMs] : null} />
            </div>
            <div className="px-3 py-2 border-t border-slate-800">
                <span className="text-slate-500 text-[11px]">{sourceNote}</span>
            </div>
        </div>
    );
};

// 解説図タブの3チャート (2026-11-21 fixed-v28): いずれも data.jma.go.jp
// 上の固定URLで、発行のたびに上書きされる。CORS は * を確認済みのため
// 時系列と同じ fetch → Blob で取得でき、GET WX でも保存される。
const WX_CHARTS = [
    { key: 'fbjp', label: 'FBJP 国内SIGWX', url: 'https://www.data.jma.go.jp/airinfo/data/pict/fbjp/fbjp.png' },
    { key: 'airspace', label: '空域気象解説', url: 'https://www.data.jma.go.jp/airinfo/data/pict/ajpn_cmnt/qyya82.png' },
    { key: 'fir', label: '福岡FIR気象解説', url: 'https://www.data.jma.go.jp/airinfo/data/pict/ajpn_cmnt/qyya83.png' },
];

const WxViewerModal = ({ depIcao, destIcao, initialTab, initialIcao, autoRouteType, autoLonType, autoFlCode, wxRecord, onClose }) => {
    const [tab, setTab] = useState(initialTab || 'lc');
    // ---- 時系列タブ (旧 JmaTafViewerModal のロジック) ----
    const airports = [];
    if (depIcao && JMA_TAF_AIRPORTS.has(depIcao)) airports.push({ icao: depIcao, role: '出発' });
    if (destIcao && destIcao !== depIcao && JMA_TAF_AIRPORTS.has(destIcao)) airports.push({ icao: destIcao, role: '到着' });
    const [currentIcao, setCurrentIcao] = useState(
        airports.some((a) => a.icao === initialIcao) ? initialIcao : (airports[0] ? airports[0].icao : initialIcao)
    );
    const [part, setPart] = useState(1);
    const [tafImgUrl, setTafImgUrl] = useState(null);
    const [tafStatus, setTafStatus] = useState('loading'); // 'loading' | 'ok' | 'stored' | 'error'
    const [tafReloadKey, setTafReloadKey] = useState(0);
    useEffect(() => {
        if (tab !== 'taf') return;
        let cancelled = false;
        let objectUrl = null;
        setTafImgUrl(null);
        setTafStatus('loading');
        (async () => {
            try {
                const res = await fetch(jmaTafUrl(currentIcao, part), { cache: 'no-store' });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const blob = await res.blob();
                if (cancelled) return;
                objectUrl = URL.createObjectURL(blob);
                setTafImgUrl(objectUrl);
                setTafStatus('ok');
            } catch (e) {
                if (cancelled) return;
                const stored = wxRecord && wxRecord.taf && wxRecord.taf[currentIcao]
                    ? wxRecord.taf[currentIcao][part === 1 ? 'p1' : 'p2'] : null;
                if (stored) { setTafImgUrl(stored); setTafStatus('stored'); }
                else setTafStatus('error');
            }
        })();
        return () => { cancelled = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
    }, [tab, currentIcao, part, tafReloadKey, wxRecord]);

    // ---- 断面タブ ----
    const [lcMode, setLcMode] = useState('route'); // 'route' | 'lon'
    const [lcRoute, setLcRoute] = useState(autoRouteType || '199');
    const [lcLon, setLcLon] = useState(autoLonType || '152');
    const lcCode = lcMode === 'route' ? lcRoute : lcLon;
    const [lcBuildKey, setLcBuildKey] = useState(0);
    const lcFrames = useMemo(() => wxBuildFrames('lc', lcCode), [lcCode, lcBuildKey]);
    const [lcIdx, setLcIdx] = useState(() => wxDefaultFrameIndex(wxBuildFrames('lc', autoRouteType || '199')));
    useEffect(() => { setLcIdx(wxDefaultFrameIndex(lcFrames)); }, [lcCode]);

    // ---- 平面タブ ----
    const [flCode, setFlCode] = useState(autoFlCode || 39);
    const [lfBuildKey, setLfBuildKey] = useState(0);
    const lfFrames = useMemo(() => wxBuildFrames('lf', flCode), [flCode, lfBuildKey]);
    const [lfIdx, setLfIdx] = useState(() => wxDefaultFrameIndex(wxBuildFrames('lf', autoFlCode || 39)));
    useEffect(() => { setLfIdx(wxDefaultFrameIndex(lfFrames)); }, [flCode]);

    // ---- 解説図タブ (2026-11-21 fixed-v28) ----
    const [cmntKey, setCmntKey] = useState('fbjp');
    const [cmntImgUrl, setCmntImgUrl] = useState(null);
    const [cmntStatus, setCmntStatus] = useState('loading'); // 'loading' | 'ok' | 'stored' | 'error'
    const [cmntReloadKey, setCmntReloadKey] = useState(0);
    useEffect(() => {
        if (tab !== 'cmnt') return;
        let cancelled = false;
        let objectUrl = null;
        setCmntImgUrl(null);
        setCmntStatus('loading');
        (async () => {
            try {
                const def = WX_CHARTS.find((c) => c.key === cmntKey);
                const res = await fetch(def.url, { cache: 'no-store' });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const blob = await res.blob();
                if (cancelled) return;
                objectUrl = URL.createObjectURL(blob);
                setCmntImgUrl(objectUrl);
                setCmntStatus('ok');
            } catch (e) {
                if (cancelled) return;
                const stored = wxRecord && wxRecord.charts3 ? wxRecord.charts3[cmntKey] : null;
                if (stored) { setCmntImgUrl(stored); setCmntStatus('stored'); }
                else setCmntStatus('error');
            }
        })();
        return () => { cancelled = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
    }, [tab, cmntKey, cmntReloadKey, wxRecord]);

    // ビューアで開いたセットは、その場で全フレームを先読みして SW
    // キャッシュに載せる (2026-11-21 fixed-v30)
    useEffect(() => { if (tab === 'lc') wxPreloadFrames(lcFrames); }, [tab, lcFrames]);
    useEffect(() => { if (tab === 'lf') wxPreloadFrames(lfFrames); }, [tab, lfFrames]);

    // GET WX 保存フレーム (validMs -> dataURL) を、コードが一致する時だけ引く
    const storedImgsFor = (setKey, code) => {
        const s = wxRecord && wxRecord.frames ? wxRecord.frames[setKey] : null;
        if (!s || String(s.code) !== String(code)) return null;
        return s.imgs || null;
    };

    const toggleBtn = (active) =>
        `px-3 py-1.5 rounded-lg font-bold text-xs sm:text-sm transition-colors shadow-sm ${active ? 'bg-cyan-600 text-white' : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600'}`;
    const tabBtn = (active) =>
        `px-3 py-1.5 rounded-lg font-black text-xs sm:text-sm transition-colors shadow-sm ${active ? 'bg-orange-500 text-white' : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600'}`;
    const chipBtn = (active) =>
        `px-2.5 py-1.5 rounded-lg font-bold text-[11px] sm:text-xs whitespace-nowrap transition-colors shadow-sm ${active ? 'bg-cyan-600 text-white' : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600'}`;
    const title = tab === 'taf'
        ? `${currentIcao} 飛行場時系列予報`
        : tab === 'lc'
            ? `断面図 ${lcMode === 'route' ? (WX_ROUTES.find((r) => r.type === lcRoute)?.label || '') : `${WX_LONS.find((l) => l.type === lcLon)?.lon.toFixed(1)}°E`}`
            : tab === 'lf'
                ? `大気平面図 ${wxFlLabel(flCode)}`
                : (WX_CHARTS.find((c) => c.key === cmntKey)?.label || '解説図');

    return (
        <div className="fixed inset-0 bg-black/85 z-[115] flex items-center justify-center p-2 sm:p-4 backdrop-blur-sm" onClick={onClose}>
            <div className="bg-slate-950 border-slate-800 border rounded-xl shadow-2xl flex flex-col max-h-[97vh] w-full" style={{ maxWidth: 'min(96vw, 980px)' }} onClick={(e) => e.stopPropagation()}>
                <div className="flex justify-between items-center px-3 py-2 border-b border-slate-800 gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                        <WindBarbIcon className="w-5 h-5 text-orange-400 shrink-0" />
                        <span className="text-white font-black font-mono truncate">{title}</span>
                        <span className="text-slate-500 text-[11px] whitespace-nowrap">気象庁</span>
                    </div>
                    <button onClick={onClose} className="text-slate-400 hover:text-white font-bold text-2xl leading-none px-1 shrink-0">&times;</button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 border-b border-slate-800">
                    <button onClick={() => setTab('taf')} className={tabBtn(tab === 'taf')}>飛行場時系列予報</button>
                    <button onClick={() => setTab('lc')} className={tabBtn(tab === 'lc')}>断面図</button>
                    <button onClick={() => setTab('lf')} className={tabBtn(tab === 'lf')}>平面図</button>
                    <button onClick={() => setTab('cmnt')} className={tabBtn(tab === 'cmnt')}>解説図</button>
                </div>

                {tab === 'taf' && (
                    <div className="flex flex-col">
                        <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-slate-800">
                            {airports.length > 1 && (
                                <div className="flex items-center gap-1.5">
                                    {airports.map((a) => (
                                        <button key={a.icao} onClick={() => setCurrentIcao(a.icao)} className={toggleBtn(currentIcao === a.icao)}>
                                            {a.role} {a.icao}
                                        </button>
                                    ))}
                                </div>
                            )}
                            <div className="flex items-center gap-1.5">
                                <button onClick={() => setPart(1)} className={toggleBtn(part === 1)}>Part 1（1時間毎）</button>
                                <button onClick={() => setPart(2)} className={toggleBtn(part === 2)}>Part 2（3時間毎）</button>
                            </div>
                            {tafStatus === 'stored' && (
                                <span className="px-2 py-0.5 rounded text-[10px] font-black bg-amber-600 text-amber-50">保存分（GET WX取得時）</span>
                            )}
                            <button onClick={() => setTafReloadKey((k) => k + 1)} className="ml-auto px-3 py-1.5 rounded-lg font-bold text-xs sm:text-sm bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600 transition-colors shadow-sm flex items-center gap-1">
                                <SafeIcon name="RefreshCw" className="w-3.5 h-3.5" /> 再取得
                            </button>
                        </div>
                        <div className="flex items-center justify-center bg-black p-1 overflow-hidden min-h-[200px]">
                            {tafStatus === 'loading' && <div className="text-slate-400 font-bold text-sm py-16">読み込み中…</div>}
                            {tafStatus === 'error' && (
                                <div className="flex flex-col items-center gap-3 py-16 px-4 text-center">
                                    <div className="text-slate-300 font-bold text-sm">取得できませんでした。オフラインか、この空港の予報が提供されていない可能性があります。</div>
                                    <button onClick={() => setTafReloadKey((k) => k + 1)} className="px-4 py-2 rounded-lg font-bold text-sm bg-slate-700 hover:bg-slate-600 text-white transition-colors shadow-sm">再試行</button>
                                </div>
                            )}
                            {(tafStatus === 'ok' || tafStatus === 'stored') && tafImgUrl && (
                                <img src={tafImgUrl} alt={`${currentIcao} 飛行場時系列予報 Part ${part}`} draggable={false}
                                    className="object-contain select-none w-full"
                                    style={{ maxHeight: 'calc(97vh - 235px)' }} />
                            )}
                        </div>
                        <div className="px-3 py-2 border-t border-slate-800">
                            <span className="text-slate-500 text-[11px]">出典：気象庁「飛行場時系列予報／飛行場時系列情報」・オフライン時は GET WX で保存した分を表示します</span>
                        </div>
                    </div>
                )}

                {tab === 'lc' && (
                    <div className="flex flex-col">
                        <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-slate-800">
                            <div className="flex items-center gap-1.5">
                                <button onClick={() => setLcMode('route')} className={toggleBtn(lcMode === 'route')}>路線</button>
                                <button onClick={() => setLcMode('lon')} className={toggleBtn(lcMode === 'lon')}>経度</button>
                            </div>
                            <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar py-0.5">
                                {lcMode === 'route'
                                    ? WX_ROUTES.map((r) => (
                                        <button key={r.type} onClick={() => setLcRoute(r.type)} className={chipBtn(lcRoute === r.type)}>{r.label}</button>
                                    ))
                                    : WX_LONS.map((l) => (
                                        <button key={l.type} onClick={() => setLcLon(l.type)} className={chipBtn(lcLon === l.type)}>{l.lon.toFixed(1)}°</button>
                                    ))}
                            </div>
                        </div>
                        <WxFramePanel frames={lcFrames} idx={lcIdx} onIdx={setLcIdx}
                            onReload={() => setLcBuildKey((k) => k + 1)}
                            storedImgs={storedImgsFor(lcMode === 'route' ? 'route' : 'lon', lcCode)}
                            sourceNote="出典：気象庁 WANLC（実況＝毎時更新／予想＝metair、初期時刻から1時間刻み）" />
                    </div>
                )}

                {tab === 'lf' && (
                    <div className="flex flex-col">
                        <div className="flex items-center gap-1.5 px-3 py-2 border-b border-slate-800 overflow-x-auto hide-scrollbar">
                            {WX_FL_CODES.map((c) => (
                                <button key={c} onClick={() => setFlCode(c)} className={chipBtn(flCode === c)}>{wxFlLabel(c)}</button>
                            ))}
                        </div>
                        <WxFramePanel frames={lfFrames} idx={lfIdx} onIdx={setLfIdx}
                            onReload={() => setLfBuildKey((k) => k + 1)}
                            storedImgs={storedImgsFor('lf', flCode)}
                            sourceNote="出典：気象庁 WANLF（実況＝毎時更新／予想＝metair、初期時刻から1時間刻み）。高度は奇数FLのみ" />
                    </div>
                )}

                {tab === 'cmnt' && (
                    <div className="flex flex-col">
                        <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-slate-800">
                            <div className="flex items-center gap-1.5">
                                {WX_CHARTS.map((c) => (
                                    <button key={c.key} onClick={() => setCmntKey(c.key)} className={toggleBtn(cmntKey === c.key)}>{c.label}</button>
                                ))}
                            </div>
                            {cmntStatus === 'stored' && (
                                <span className="px-2 py-0.5 rounded text-[10px] font-black bg-amber-600 text-amber-50">保存分（GET WX取得時）</span>
                            )}
                            <button onClick={() => setCmntReloadKey((k) => k + 1)} className="ml-auto px-3 py-1.5 rounded-lg font-bold text-xs sm:text-sm bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600 transition-colors shadow-sm flex items-center gap-1">
                                <SafeIcon name="RefreshCw" className="w-3.5 h-3.5" /> 再取得
                            </button>
                        </div>
                        <div className="flex items-center justify-center bg-black p-1 overflow-hidden min-h-[200px]">
                            {cmntStatus === 'loading' && <div className="text-slate-400 font-bold text-sm py-16">読み込み中…</div>}
                            {cmntStatus === 'error' && (
                                <div className="flex flex-col items-center gap-3 py-16 px-4 text-center">
                                    <div className="text-slate-300 font-bold text-sm">取得できませんでした。オフラインで、保存分も無い可能性があります。</div>
                                    <button onClick={() => setCmntReloadKey((k) => k + 1)} className="px-4 py-2 rounded-lg font-bold text-sm bg-slate-700 hover:bg-slate-600 text-white transition-colors shadow-sm">再試行</button>
                                </div>
                            )}
                            {(cmntStatus === 'ok' || cmntStatus === 'stored') && cmntImgUrl && (
                                <img src={cmntImgUrl} alt={WX_CHARTS.find((c) => c.key === cmntKey)?.label} draggable={false}
                                    className="object-contain select-none w-full"
                                    style={{ maxHeight: 'calc(97vh - 235px)' }} />
                            )}
                        </div>
                        <div className="px-3 py-2 border-t border-slate-800">
                            <span className="text-slate-500 text-[11px]">出典：気象庁（航空気象解説・国内悪天予想図）・オフライン時は GET WX で保存した分を表示します</span>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

// GET WX で保存された時系列レコード ('7pt-wx') の読み取り (2026-11-21 fixed-v27)
// identity の作り方は App 側の skewtIdentityOf と同一 (loadId 優先)。
const wxIdentityOf = (nd) => {
    if (!nd) return null;
    if (nd.loadId) return 'L' + nd.loadId;
    if (nd.fNo || nd.depIcao || nd.destIcao || nd.pDate) {
        return 'F' + [nd.fNo || '', nd.depIcao || '', nd.destIcao || '', nd.pDate || ''].join('|');
    }
    return null;
};
const wxIdbLoadRecord = async () => {
    const db = await new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB unavailable')); return; }
        const req = indexedDB.open('7pt-wx', 1);
        req.onupgradeneeded = () => {
            const d = req.result;
            if (!d.objectStoreNames.contains('wx')) d.createObjectStore('wx');
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
    try {
        return await new Promise((resolve, reject) => {
            const rq = db.transaction('wx', 'readonly').objectStore('wx').get('latest');
            rq.onsuccess = () => resolve(rq.result || null);
            rq.onerror = () => reject(rq.error);
        });
    } finally { db.close(); }
};


// =========================================================================
// 元の STD/STA の保存 (2026-11-28 fixed-v35): 改訂版 CFP は ETD/ETA のみで
// 元の STD/STA が分からないため、通常版を読み込んだときに IndexedDB
// '7pt-sched' へ便単位 (便名|日付|出発地|到着地) で保存し、改訂版の
// 読み込み時に引き当てる。手入力した値も同じ場所に保存する。
const schedIdbOpen = () => new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB unavailable')); return; }
    const req = indexedDB.open('7pt-sched', 1);
    req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains('sched')) d.createObjectStore('sched');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
});
const schedIdbLoad = async (key) => {
    let db;
    try { db = await schedIdbOpen(); } catch (e) { return null; }
    try {
        return await new Promise((resolve) => {
            const rq = db.transaction('sched', 'readonly').objectStore('sched').get(key);
            rq.onsuccess = () => resolve(rq.result || null);
            rq.onerror = () => resolve(null);
        });
    } finally { db.close(); }
};
const schedIdbSave = async (key, rec) => {
    let db;
    try { db = await schedIdbOpen(); } catch (e) { return; }
    try {
        await new Promise((resolve) => {
            const rq = db.transaction('sched', 'readwrite').objectStore('sched').put(rec, key);
            rq.onsuccess = () => resolve();
            rq.onerror = () => resolve();
        });
    } finally { db.close(); }
};

// STD/STA 手入力ダイアログ (2026-11-28 fixed-v35): 紙の CFP 等で元の
// 時刻が分かる場合に、Z 時刻の4桁で入力して保存する。
// アプリ内テンキー (2026-11-29 fixed-v39 でコンポーネント化): OS キーボードは
// 端末・欄ごとに「-」「/」等のキーが無いことがあるため、数字入力はこれで統一する。
// extraKey には欄専用の記号 ('-' / '/' / '.') を渡す。decimalField のときだけ
// 「.」キーも有効になる。onKey には '0'〜'9' / 'bs' / 'clear' / 'done' /
// '.' / extraKey の文字が渡る。
const TenkeyPad = ({ label, value, extraKey, decimalField, onKey, zClass = 'z-50', showNow = false, onClose, doneLabel = '完了' }) => (
  <div className={`fixed inset-0 ${zClass} flex items-end justify-center`}>
    <div className="absolute inset-0 bg-black/60 animate-in fade-in duration-200 pointer-events-none" />
    <div className="relative w-full max-w-sm bg-slate-800 border-t-4 border-blue-400 rounded-t-2xl shadow-[0_-8px_40px_rgba(59,130,246,0.45)] px-3 pt-2.5 animate-in slide-in-from-bottom duration-300" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }} onPointerDown={(e) => e.preventDefault()}>
      <div className="flex items-center justify-between mb-2 px-1">
        <span className="text-[12px] font-black text-blue-300 tracking-wider bg-blue-500/20 border border-blue-400/50 rounded px-1.5 py-0.5">{label}</span>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xl font-black text-white">{value || '—'}</span>
          {onClose && (
            <button type="button" onClick={onClose} aria-label="閉じる"
              className="w-7 h-7 rounded-full bg-slate-700 hover:bg-slate-600 border border-slate-500 text-slate-200 text-sm font-black flex items-center justify-center">✕</button>
          )}
        </div>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {['1', '2', '3', 'bs', '4', '5', '6', 'clear', '7', '8', '9', 'x', 'extra', '0', '.', 'done'].map((k) => {
          if (k === 'x') {
            if (!showNow) return <div key="x" />;
            return (
              <button key="x" type="button" onClick={() => onKey('now')}
                className="h-14 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-black transition-colors">NOW</button>
            );
          }
          const isExtra = k === 'extra';
          const label2 = k === 'bs' ? '⌫' : k === 'clear' ? 'C' : k === 'done' ? doneLabel : isExtra ? (extraKey || '') : k;
          const disabled = (isExtra && !extraKey) || (k === '.' && !decimalField);
          const action = isExtra ? extraKey : k;
          return (
            <button key={k} type="button" disabled={disabled}
              onClick={() => { if (action) onKey(action); }}
              className={`h-14 rounded-lg font-mono text-xl font-bold transition-colors border ${k === 'done' ? 'bg-blue-600 hover:bg-blue-500 border-blue-400 text-white text-base font-black' : 'bg-slate-700 hover:bg-slate-600 border-slate-500 text-white'} ${disabled ? 'opacity-30' : ''}`}>
              {label2}
            </button>
          );
        })}
      </div>
    </div>
  </div>
);

const SchedInputModal = ({ isOpen, initialStd, initialSta, onClose, onSave }) => {
    const [stdText, setStdText] = useState('');
    const [staText, setStaText] = useState('');
    const [padField, setPadField] = useState(null); // 'std' | 'sta' | null (fixed-v39: ダイアログ内テンキー)
    useEffect(() => {
        if (isOpen) { setStdText(initialStd || ''); setStaText(initialSta || ''); setPadField(null); }
    }, [isOpen, initialStd, initialSta]);
    const modalPadKey = (key) => {
        const cur = padField === 'std' ? stdText : staText;
        const set = padField === 'std' ? setStdText : setStaText;
        if (key === 'done') { setPadField(null); return; }
        if (key === 'clear') { set(''); return; }
        if (key === 'bs') { set(cur.slice(0, -1)); return; }
        if (/^\d$/.test(key)) set((cur + key).slice(0, 4));
    };
    if (!isOpen) return null;
    const valid = /^\d{4}$/.test(stdText) && /^\d{4}$/.test(staText);
    const inputCls = "bg-slate-800 border border-slate-600 rounded px-2 py-1.5 text-base font-mono font-black text-white text-center w-24 focus:outline-none focus:border-blue-500";
    return (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={onClose}>
            <div className="bg-[#0f172a] border border-slate-600 rounded-xl shadow-2xl w-full max-w-xs p-4" onClick={(e) => e.stopPropagation()}>
                <div className="text-sm font-black text-white mb-1">元の STD / STA を入力</div>
                <div className="text-[11px] text-slate-400 mb-3">Z時刻の4桁で入力してください。保存され、ETD/ETAと併記されます。</div>
                <div className="flex items-end justify-center gap-4 mb-4">
                    <div className="flex flex-col items-center gap-1">
                        <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">STD (Z)</label>
                        <input type="text" readOnly inputMode="none" lang="en" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                            placeholder="1055" value={stdText}
                            onChange={(e) => setStdText(e.target.value.replace(/[^0-9]/g, ''))}
                            onFocus={() => setPadField('std')} className={inputCls} />
                    </div>
                    <div className="flex flex-col items-center gap-1">
                        <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">STA (Z)</label>
                        <input type="text" readOnly inputMode="none" lang="en" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                            placeholder="1235" value={staText}
                            onChange={(e) => setStaText(e.target.value.replace(/[^0-9]/g, ''))}
                            onFocus={() => setPadField('sta')} className={inputCls} />
                    </div>
                </div>
                <div className="flex gap-2">
                    <button type="button" onClick={onClose} className="flex-1 px-3 py-2 rounded bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm font-bold">キャンセル</button>
                    <button type="button" disabled={!valid} onClick={() => onSave(stdText, staText)}
                        className="flex-1 px-3 py-2 rounded bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-sm font-black">保存</button>
                </div>
                {padField && (
                    <TenkeyPad label={padField === 'std' ? 'STD (Z)' : 'STA (Z)'} value={padField === 'std' ? stdText : staText}
                        extraKey={null} decimalField={false} onKey={modalPadKey} zClass="z-[60]" onClose={() => setPadField(null)} />
                )}
            </div>
        </div>
    );
};

// =========================================================================
// EXPORT 用の元PDF (CFP) の IndexedDB 永続化 (2026-11-16 fixed-v13)
// 従来、元PDFのバイト列とテキスト座標はセッション復元で意図的に落として
// いたため、アプリ再起動のたびに EXPORT の初回でファイル再選択が必要
// だった。運航中の再起動でも即座に EXPORT できるよう、本人の指示で設計を
// 変更し、PDF バイト列とテキスト座標を loadId と紐付けて IndexedDB に
// 1件だけ保持する。座標も一緒に保存するのは、復元時に pdf.js で
// 再抽出せずに済ませるため。
// DB は SKEW-T 画像用の '7pt-skewt' (App 側が version 1 で開く) とは分けた
// 専用 DB とする。同じ DB を別バージョンで開くと VersionError になり、
// App 側の SKEW-T 永続化を壊す恐れがあるため。
// =========================================================================
const CFP_PDF_IDB_NAME = '7pt-cfp-pdf';
const CFP_PDF_IDB_STORE = 'pdf';
const CFP_PDF_IDB_KEY = 'latest';

const cfpPdfIdbOpen = () => new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB unavailable')); return; }
    const req = indexedDB.open(CFP_PDF_IDB_NAME, 1);
    req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(CFP_PDF_IDB_STORE)) db.createObjectStore(CFP_PDF_IDB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
});

const cfpPdfIdbSave = async (record) => {
    const db = await cfpPdfIdbOpen();
    try {
        await new Promise((resolve, reject) => {
            const tx = db.transaction(CFP_PDF_IDB_STORE, 'readwrite');
            tx.objectStore(CFP_PDF_IDB_STORE).put(record, CFP_PDF_IDB_KEY);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
    } finally { db.close(); }
};

const cfpPdfIdbLoad = async () => {
    const db = await cfpPdfIdbOpen();
    try {
        return await new Promise((resolve, reject) => {
            const req = db.transaction(CFP_PDF_IDB_STORE, 'readonly').objectStore(CFP_PDF_IDB_STORE).get(CFP_PDF_IDB_KEY);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => reject(req.error);
        });
    } finally { db.close(); }
};

// loadId の一致判定。fixed-v12 の handleExportPDF の利用時ガードと同一の
// 規則: 両側にあれば一致が必須、片側だけにある場合は別便の可能性を排除
// できないため一致とみなさない。どちらにも無い場合のみ一致とみなす。
const cfpPdfLoadIdMatches = (recordLoadId, currentLoadId) => {
    const a = recordLoadId ?? null;
    const b = currentLoadId ?? null;
    return (a === null && b === null) || (a !== null && a === b);
};

// 永続化レコードの復元可否: レコードがあり、バイト列が空でなく、テキスト
// 座標が配列で、loadId が現在の便と一致する場合だけ、exportPdfCache に
// そのまま入れられる形で返す。それ以外 (別便のレコード等) は null を
// 返し、レコード自体は消さない (次の保存で上書きされる)。
const cfpPdfRestoreDecision = (record, currentLoadId) => {
    if (!record) return null;
    if (!record.bytes || record.bytes.length === 0) return null;
    if (!Array.isArray(record.textPositions)) return null;
    if (!cfpPdfLoadIdMatches(record.loadId, currentLoadId)) return null;
    return { loadId: record.loadId ?? null, bytes: record.bytes, textPositions: record.textPositions };
};


export const NavlogView = ({ flightId, state, updateState, onApplyFlightPlan, navlogData, skewtPages, skewtNightPages, onRequestSkewtPoint }) => {
  const [takeoffTime, setTakeoffTime] = useState('');
  const [actuals, setActuals] = useState({});
  const [toastMessage, setToastMessage] = useState("");
  
  const [isGraphOpen, setIsGraphOpen] = useState(false);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [isDistCheckOpen, setIsDistCheckOpen] = useState(false);
  const [skewtViewerIndex, setSkewtViewerIndex] = useState(null); // SKEW-T ビューアで表示中のページindex (null=閉)
  const [wxViewer, setWxViewer] = useState(null); // WX ビューア {tab:'taf'|'lc'|'lf', icao} (null=閉、2026-11-21 fixed-v27)
  const [skewtPendingRow, setSkewtPendingRow] = useState(null); // SKEW-T 追加生成中の行index (null=なし、2026-11-15 fixed-v10)
  const [memoModal, setMemoModal] = useState({ isOpen: false, wp: '', text: '' });

  const [activeAlerts, setActiveAlerts] = useState({});
  const [triggeredAlerts, setTriggeredAlerts] = useState({});
  const [popupWp, setPopupWp] = useState(null);
  
  const [timerPopupData, setTimerPopupData] = useState(null);
  
  const holdTimeout = useRef(null);
  const rowRefs = useRef([]);
  const hasAutoScrolled = useRef(false);
  const lastLoadId = useRef(null);
  const pdfExportInputRef = useRef(null); 
  // ▼ EXPORT 用に手動選択した元PDFの保持 (2026-11-16 fixed-v12)。
  //    セッション復元では navlogData.originalPdfBytes が復元されないため、従来は
  //    EXPORT のたびに再選択が必要だった。同一便チェックを通過した PDF の
  //    バイト列とテキスト座標を、選択時点の loadId と一緒に保持し、同じ
  //    セッション内の再 EXPORT では再選択なしで書き出す。別便の読込で破棄し、
  //    利用時にも loadId の一致を確認する (v5 の同一性ガードと同じ考え方)。
  // ▼ fixed-v13: このメモリ内保持の下に IndexedDB 永続化を追加した。
  //    フレッシュ読込・手動選択のたびに同じ内容を専用 DB (7pt-cfp-pdf) へ
  //    保存し、セッション復元時は loadId の一致を確認してこの保持へ復元
  //    する。そのため再起動後の初回 EXPORT でも再選択は不要になる。
  const [exportPdfCache, setExportPdfCache] = useState(null);
  // 永続化済みの (loadId, バイト列参照) を記録し、同じ内容の再保存を避ける。
  const cfpPdfSavedRef = useRef(null);

  // 元PDFを IndexedDB へ永続化する (fire-and-forget: 失敗しても EXPORT 自体は
  // メモリ内保持で継続できるため、呼び出し側は待たない)。
  const persistExportPdf = (loadId, bytes, textPositions) => {
      if (!bytes || bytes.length === 0 || !Array.isArray(textPositions)) return;
      const saved = cfpPdfSavedRef.current;
      if (saved && saved.loadId === (loadId ?? null) && saved.bytes === bytes) return;
      cfpPdfSavedRef.current = { loadId: loadId ?? null, bytes };
      cfpPdfIdbSave({ loadId: loadId ?? null, savedAt: Date.now(), bytes, textPositions }).catch(() => {});
  };

  const [flightPlan, setFlightPlan] = useState(DEFAULT_FLIGHT_PLAN_DATA);
  const [flightNo, setFlightNo] = useState("ANA0110");
  const [routeInfo, setRouteInfo] = useState("RJTT - KJFK");
  const [parsedDepIcao, setParsedDepIcao] = useState("");
  const [parsedReg, setParsedReg] = useState("JA796A");
  const [parsedPzfw, setParsedPzfw] = useState(475.6);
  const [parsedTaxiOut, setParsedTaxiOut] = useState(20); 
  const [parsedTaxiIn, setParsedTaxiIn] = useState(5); 
  const [parsedDate, setParsedDate] = useState("16JUL26");
  const [parsedSta, setParsedSta] = useState("");
  // 元の STD/STA (改訂版 CFP での併記用、2026-11-28 fixed-v35)
  const [schedTimes, setSchedTimes] = useState(null); // { std: '1055', sta: '1235' } (Z, HHMM)
  const [localSchedSta, setLocalSchedSta] = useState(""); // 元の STA の現地時刻 (到着空港TZ)
  const [isSchedInputOpen, setIsSchedInputOpen] = useState(false);
  const [parsedDestIcao, setParsedDestIcao] = useState("KJFK");
  const [is15gLimit, setIs15gLimit] = useState(false);
  const [parsedEetList, setParsedEetList] = useState([]);

  const [localStd, setLocalStd] = useState("");
  const [localSta, setLocalSta] = useState("");
  const [localBlockIn, setLocalBlockIn] = useState("");
  const [localLdg, setLocalLdg] = useState("");

  const [destWeather, setDestWeather] = useState(null);
  const [lastFetchedBlockInMins, setLastFetchedBlockInMins] = useState(null);
  const [lastFetchedDestIcao, setLastFetchedDestIcao] = useState(null);
  const [lastFetchedDate, setLastFetchedDate] = useState(null);
  const [parsedEtopsInfo, setParsedEtopsInfo] = useState(null);
  
  const [flightTimeStr, setFlightTimeStr] = useState("");

  const [currentUtcMins, setCurrentUtcMins] = useState(() => {
      const now = new Date();
      return now.getUTCHours() * 60 + now.getUTCMinutes();
  });

  useEffect(() => {
      const timer = setInterval(() => {
          const now = new Date();
          const newMins = now.getUTCHours() * 60 + now.getUTCMinutes();
          setCurrentUtcMins(prev => prev !== newMins ? newMins : prev);
      }, 10000);
      return () => clearInterval(timer);
  }, []);

  const calculatedData = useMemo(() => {
    const data = [];
    const takeoffMinutes = timeToMinutes(takeoffTime);
    
    // 確実な機番マッピングからの取得
    const acType = REG_MAP[parsedReg] || "77W";
    const perfTable = MAX_ALT_DATA[acType] || MAX_ALT_DATA["77W"];
    
    const isNearestAirportEligible = !!ADEQUATE_AIRPORTS[acType];

    let currentDiff = 0;
    let totalBurnDiff = 0, lastValidWpIndex = -1;
    let latestAtoTimeDiff = 0;

    let activeDiffForETA = 0;
    let lastAtoIndexForETA = -1;
    for (let i = 0; i < flightPlan.length; i++) {
        const wpActual = actuals[flightPlan[i].wp] || {};
        if (wpActual.ato && takeoffMinutes !== null) {
            const atoMins = timeToMinutes(wpActual.ato);
            if (atoMins !== null) {
                lastAtoIndexForETA = i;
                const originalEtoMins = takeoffMinutes + flightPlan[i].ctme;
                let diff = atoMins - originalEtoMins;
                if (diff < -720) diff += 1440; if (diff > 720) diff -= 1440;
                activeDiffForETA = diff;
                
                currentDiff = diff;
                latestAtoTimeDiff = diff;
            }
        }
    }

    let estLandingTimeMins = null;
    if (takeoffMinutes !== null && flightPlan.length > 0) {
        if (lastAtoIndexForETA !== -1) {
            estLandingTimeMins = takeoffMinutes + flightPlan[flightPlan.length - 1].ctme + activeDiffForETA;
        } else {
            estLandingTimeMins = takeoffMinutes + flightPlan[flightPlan.length - 1].ctme;
        }
    }
    const estBlockInMins = estLandingTimeMins !== null ? estLandingTimeMins + parsedTaxiIn : null;

    currentDiff = 0;
    for (let i = 0; i < flightPlan.length; i++) {
      const wpPlan = flightPlan[i];
      const wpActual = actuals[wpPlan.wp] || {};
      
      let revisedEtoStr = "";
      let revisedEtoMins = null; 
      let timeDiffStr = "";
      let originalEtoMins = (takeoffMinutes !== null ? takeoffMinutes : 0) + wpPlan.ctme;
      let appliedDiff = currentDiff;

      if (takeoffMinutes !== null) {
          const calculatedEtoMins = originalEtoMins + currentDiff;
          revisedEtoMins = calculatedEtoMins;
          revisedEtoStr = minutesToTime(calculatedEtoMins);

          if (wpActual.ato) {
              const atoMins = timeToMinutes(wpActual.ato);
              if (atoMins !== null) {
                  let diff = atoMins - originalEtoMins; 
                  if (diff < -720) diff += 1440; if (diff > 720) diff -= 1440;
                  
                  timeDiffStr = formatTimeDiff(diff);
                  currentDiff = diff; 
                  revisedEtoMins = atoMins; // ATOがある場合はATOを通過時間としてEET計算のベースにする
              }
          }
      }

      let fuelDiff = null, currentWeight = parsedPzfw + (wpPlan.fob || 0);
      
      if (wpActual.afob && wpPlan.fob) {
        const afobVal = parseFloat(wpActual.afob);
        if (!isNaN(afobVal)) {
          fuelDiff = afobVal - wpPlan.fob; totalBurnDiff = fuelDiff; lastValidWpIndex = i; currentWeight = parsedPzfw + afobVal; 
        }
      }

      const maxAlt = interpolateAlt(currentWeight, perfTable, is15gLimit, wpPlan.isaDev);

      let nearestAirports = [];
      if (isNearestAirportEligible && (wpPlan.latLon || wpPlan.wp)) {
         nearestAirports = findNearestAirports(wpPlan.wp, wpPlan.latLon, acType);
      }

      data.push({
        ...wpPlan, revisedEtoStr, revisedEtoMins, ato: wpActual.ato || "", timeDiffStr, afob: wpActual.afob || "", memo: wpActual.memo || "",
        fuelDiff, maxAlt, currentWeight: currentWeight.toFixed(1), actAlt: wpActual.actAlt || "",
        actTmp: wpActual.actTmp || "", actWind: wpActual.actWind || "",
        nearestAirports, originalEtoMins, appliedDiff
      });
    }

    return { flightData: data, totalBurnDiff, lastValidWpIndex, estLandingTimeStr: minutesToTime(estLandingTimeMins), estBlockInStr: minutesToTime(estBlockInMins), estBlockInMins, estLandingTimeMins, latestAtoTimeDiffStr: formatTimeDiff(latestAtoTimeDiff), latestAtoTimeDiff, isNearestAirportEligible, takeoffMinutes };
  }, [takeoffTime, actuals, flightPlan, parsedPzfw, parsedReg, is15gLimit, parsedTaxiIn]);

  // SKEW-T ページ ↔ プラン行の対応 (SKEWT 列のボタン配置用)
  const skewtMatch = useMemo(() => matchSkewtPagesToRows(skewtPages, calculatedData.flightData, parsedDepIcao, parsedDestIcao), [skewtPages, calculatedData.flightData, parsedDepIcao, parsedDestIcao]);
  // 気象庁時系列予報用: ヘッダー表示とボタン判定に使う出発/到着コード。パース値が無い間は routeInfo 文字列から補う (2026-11-20 fixed-v24)
  const jmaRouteParts = String(routeInfo || '').split('-').map((t) => t.trim());
  const jmaDepIcao = parsedDepIcao || jmaRouteParts[0] || '';
  const jmaDestIcao = parsedDestIcao || jmaRouteParts[1] || '';

  // WX ビューアの自動選択 (2026-11-21 fixed-v27): 路線は端点ペアが一致する
  // もの (無ければ全国199)、経度は出発・到着の中間経度に最も近いもの、
  // FL は計画高度 (plnAlt) の最大値に最も近い奇数 FL。
  const wxAutoRouteType = useMemo(() => {
      const norm = (c) => (c === 'RJAA' ? 'RJTT' : c);
      const dep = norm(jmaDepIcao), dest = norm(jmaDestIcao);
      for (const [type, ends] of Object.entries(WX_ROUTE_ENDPOINTS)) {
          if ((dep === ends[0] && dest === ends[1]) || (dep === ends[1] && dest === ends[0])) return type;
      }
      return '199';
  }, [jmaDepIcao, jmaDestIcao]);
  const wxAutoLonType = useMemo(() => {
      const rows = (calculatedData && calculatedData.flightData) || [];
      const coordOf = (pred) => {
          const row = rows.find(pred);
          return row ? (parseCoordString(row.latLon) || parseCoordString(row.wp)) : null;
      };
      const depC = coordOf((r) => r.wp === jmaDepIcao) || (rows.length ? (parseCoordString(rows[0].latLon) || parseCoordString(rows[0].wp)) : null);
      const destC = coordOf((r) => r.wp === jmaDestIcao) || (rows.length ? (parseCoordString(rows[rows.length - 1].latLon) || parseCoordString(rows[rows.length - 1].wp)) : null);
      if (!depC || !destC) return '152';
      const midLon = (depC.lon + destC.lon) / 2;
      let best = '152', bestDiff = Infinity;
      for (const l of WX_LONS) { const d = Math.abs(l.lon - midLon); if (d < bestDiff) { bestDiff = d; best = l.type; } }
      return best;
  }, [calculatedData, jmaDepIcao, jmaDestIcao]);
  const wxAutoFlCode = useMemo(() => {
      const rows = (calculatedData && calculatedData.flightData) || [];
      let maxFl = 0;
      for (const r of rows) {
          const m = String(r.plnAlt || '').match(/(\d{2,3})/);
          if (m) { const v = parseInt(m[1], 10); if (v > maxFl) maxFl = v; }
      }
      if (!maxFl) return 39;
      let code = Math.round(maxFl / 10);
      if (code % 2 === 0) code = code >= 45 ? code - 1 : code + 1;
      return Math.max(5, Math.min(45, code));
  }, [calculatedData]);

  // 便が読み込まれた時点でも自動選択分を先読みする (2026-11-21 fixed-v30):
  // GET WX を押す前に SW が有効化されているとは限らないため、表示の機会が
  // あるうちにキャッシュを温めておく。identity ごとに1回だけ。
  const wxWarmupIdentityRef = useRef(null);
  useEffect(() => {
      const id = wxIdentityOf(navlogData);
      if (!id || wxWarmupIdentityRef.current === id) return;
      // 自動選択 (特に FL と経度) が確定してから温める。行がまだ無い段階で
      // 既定値のまま先読みしてしまうと、identity ガードで二度目が効かない。
      if (!calculatedData || !Array.isArray(calculatedData.flightData) || calculatedData.flightData.length === 0) return;
      wxWarmupIdentityRef.current = id;
      wxPreloadFrames([
          ...wxBuildFrames('lc', wxAutoRouteType),
          ...wxBuildFrames('lc', wxAutoLonType),
          ...wxBuildFrames('lf', wxAutoFlCode),
      ]);
  }, [navlogData, wxAutoRouteType, wxAutoLonType, wxAutoFlCode]);

  // GET WX で保存された時系列レコード (同一 identity のものだけ保持)
  const [wxRecord, setWxRecord] = useState(null);
  const wxRefreshRecord = async () => {
      try {
          const rec = await wxIdbLoadRecord();
          const id = wxIdentityOf(navlogData);
          setWxRecord(rec && id && rec.identity === id ? rec : null);
      } catch (e) { /* 読めなければ保存分なしとして扱う */ }
  };
  useEffect(() => { wxRefreshRecord(); }, [navlogData]);
  // GET WX 完了の合図で、自動選択した断面・平面フレームを先読みして
  // Cache Storage に入れ (オフライン再表示用)、時系列レコードも読み直す
  useEffect(() => {
      const handler = () => {
          // 路線断面は全種を先読みする (2026-11-21 fixed-v31)。他路線の
          // 断面も運航の参考になるため (例: 福岡→羽田で鹿児島-東京を見る)。
          // 経度断面・平面図は自動選択分のみ。
          const frames = [
              ...WX_LC_ROUTES.flatMap((r) => wxBuildFrames('lc', r.type)),
              ...wxBuildFrames('lc', wxAutoLonType),
              ...wxBuildFrames('lf', wxAutoFlCode),
          ];
          wxPreloadFrames(frames);
          wxRefreshRecord();
      };
      window.addEventListener('getwx-preload', handler);
      return () => window.removeEventListener('getwx-preload', handler);
  }, [wxAutoRouteType, wxAutoLonType, wxAutoFlCode, navlogData]);

  // 管制移管高度のブランク区間 (2026-11-19 fixed-v22): 移管高度が付く最初の
  // 行のインデックスと、その行以降のウェイポイント名集合。表示・EXPORT・
  // SYNC の3か所で同じ区間を使う。
  const transferBlankFrom = useMemo(() => {
      const fd = calculatedData && calculatedData.flightData;
      if (!fd || !parsedDestIcao) return -1;
      for (let i = 0; i < fd.length; i++) {
          if (findTransferAlt(parsedDestIcao, parsedDepIcao, fd[i].wp)) return i;
      }
      return -1;
  }, [calculatedData, parsedDestIcao, parsedDepIcao]);
  const transferBlankWpSet = useMemo(() => {
      if (transferBlankFrom < 0 || !calculatedData || !calculatedData.flightData) return new Set();
      return new Set(calculatedData.flightData.slice(transferBlankFrom).map(r => r.wp));
  }, [calculatedData, transferBlankFrom]);

  // ヘッダー表示用の移管ポイント一覧 (2026-11-23 fixed-v32): 全行を走査し、
  // 移管高度表に一致した (ポイント名, 高度) を航路順に集める。重複は除く。
  const transferPoints = useMemo(() => {
      const fd = calculatedData && calculatedData.flightData;
      if (!fd || !parsedDestIcao) return [];
      const seen = new Set();
      const out = [];
      for (const row of fd) {
          const alt = findTransferAlt(parsedDestIcao, parsedDepIcao, row.wp);
          if (alt && !seen.has(row.wp)) { seen.add(row.wp); out.push({ wp: row.wp, alt }); }
      }
      return out;
  }, [calculatedData, parsedDestIcao, parsedDepIcao]);
  // SYNC (QR) 送信用: ブランク区間の ALT/TMP/WND を落とした actuals
  const syncActuals = useMemo(() => {
      if (!actuals || transferBlankWpSet.size === 0) return actuals;
      const out = {};
      for (const [wp, v] of Object.entries(actuals)) {
          out[wp] = transferBlankWpSet.has(wp) ? { ...v, actAlt: '', actTmp: '', actWind: '' } : v;
      }
      return out;
  }, [actuals, transferBlankWpSet]);

  const etopsTimeDiff = useMemo(() => {
    const hasAto = Object.values(actuals).some(v => v && v.ato);
    if (!hasAto) return 0;

    if (!takeoffTime || !navlogData || navlogData.stdH === undefined) return 0;
    const toMins = timeToMinutes(takeoffTime);
    if (toMins === null) return 0;

    const stdMins = navlogData.stdH * 60 + navlogData.stdM;
    
    let depDiff = toMins - stdMins;
    if (depDiff < -720) depDiff += 1440;
    if (depDiff > 720) depDiff -= 1440;

    return depDiff + (calculatedData.latestAtoTimeDiff || 0);
  }, [takeoffTime, navlogData, calculatedData.latestAtoTimeDiff, actuals]);

  const activeEtopsAirport = useMemo(() => {
      if (!takeoffTime || !parsedEtopsInfo || !parsedEtopsInfo.data || !calculatedData.flightData) return null;
      
      const toMins = timeToMinutes(takeoffTime);
      if (toMins === null) return null;

      let elapsedMins = currentUtcMins - toMins;
      if (elapsedMins < -720) elapsedMins += 1440;
      if (elapsedMins > 720) elapsedMins -= 1440;

      elapsedMins -= (calculatedData.latestAtoTimeDiff || 0);

      let eepCtme = null;
      let expCtme = null;
      
      calculatedData.flightData.forEach(row => {
          if (/^EEP\d*$/i.test(row.wp)) {
              if (eepCtme === null) eepCtme = row.ctme; 
          }
          if (/^EXP\d*$/i.test(row.wp)) {
              expCtme = row.ctme; 
          }
      });

      if (eepCtme === null) eepCtme = parsedEtopsInfo.eepCtme || 0;
      if (expCtme === null) expCtme = parsedEtopsInfo.expCtme || 9999;

      if (elapsedMins < eepCtme || elapsedMins > expCtme) {
          return null;
      }

      for (let i = 0; i < parsedEtopsInfo.data.length; i++) {
          const item = parsedEtopsInfo.data[i];
          if (elapsedMins <= item.endCtme) {
              return item.airport;
          }
      }
      
      return parsedEtopsInfo.data[parsedEtopsInfo.data.length - 1].airport;
  }, [takeoffTime, currentUtcMins, parsedEtopsInfo, calculatedData.latestAtoTimeDiff, calculatedData.flightData]);

  useEffect(() => {
    if (navlogData && navlogData.newPlan && navlogData.newPlan.length > 0) {
        setFlightPlan(navlogData.newPlan);
        setFlightNo(navlogData.fNo);
        setRouteInfo(navlogData.rInfo);
        setParsedDepIcao(navlogData.depIcao);
        setParsedReg(navlogData.pReg);
        setParsedPzfw(navlogData.pPzfw);
        
        if (navlogData.pTaxiOut !== undefined) setParsedTaxiOut(navlogData.pTaxiOut);
        if (navlogData.pTaxiIn !== undefined) setParsedTaxiIn(navlogData.pTaxiIn);
        
        if (navlogData.pDate) setParsedDate(navlogData.pDate);
        if (navlogData.destIcao) setParsedDestIcao(navlogData.destIcao);

        if (navlogData.staH !== undefined && navlogData.staM !== undefined) {
            setParsedSta(`${String(navlogData.staH).padStart(2, '0')}${String(navlogData.staM).padStart(2, '0')}`);
        }
        
        if (navlogData.fltTimeH !== undefined && navlogData.fltTimeM !== undefined) {
             setFlightTimeStr(`${String(navlogData.fltTimeH).padStart(2, '0')}:${String(navlogData.fltTimeM).padStart(2, '0')}`);
        } else {
             setFlightTimeStr("");
        }

        if (navlogData.parsedEtopsInfo !== undefined) {
            setParsedEtopsInfo(navlogData.parsedEtopsInfo);
        } else {
            setParsedEtopsInfo(null);
        }
        
        if (navlogData.eetList !== undefined) {
            setParsedEetList(navlogData.eetList);
        } else {
            setParsedEetList([]);
        }

        hasAutoScrolled.current = false;
        
        if (navlogData.isNew && navlogData.loadId !== lastLoadId.current) {
            lastLoadId.current = navlogData.loadId;

            setActuals({});
            setExportPdfCache(null); // 別便の PDF を保持し続けない (fixed-v12)
            setMemoModal({ isOpen: false, wp: '', text: '' });
            setIsDistCheckOpen(false);
            setIsGraphOpen(false);
            setActiveAlerts({});
            setTriggeredAlerts({});
            setPopupWp(null);
            setTimerPopupData(null);
            
            if (navlogData.stdH !== undefined && navlogData.stdM !== undefined && !isNaN(navlogData.stdH) && !isNaN(navlogData.stdM)) {
                const taxiOut = navlogData.pTaxiOut !== undefined && !isNaN(navlogData.pTaxiOut) ? navlogData.pTaxiOut : 20;
                const defaultToMins = (navlogData.stdH * 60 + navlogData.stdM + taxiOut) % 1440;
                setTakeoffTime(minutesToTime(defaultToMins));
            } else {
                setTakeoffTime('');
            }
        } else if (!navlogData.isNew) {
            setActuals(prev => ({ ...prev }));
        }
    }
  }, [navlogData]);

  // ▼ フレッシュ読込で元PDFが得られたら IndexedDB へ永続化する (fixed-v13)。
  //    セッション復元では navlogData にバイト列が無いため、その場合は何も
  //    しない (下の復元 effect が担当する)。
  useEffect(() => {
    if (!navlogData) return;
    const bytes = navlogData.originalPdfBytes;
    if (bytes && bytes.length > 0 && Array.isArray(navlogData.textPositions)) {
        persistExportPdf(navlogData.loadId ?? null, bytes, navlogData.textPositions);
    }
  }, [navlogData]);

  // ▼ セッション復元時 (navlogData に元PDFが無い場合) は IndexedDB から
  //    復元する (fixed-v13)。loadId が現在の便と一致するレコードだけを
  //    exportPdfCache へ入れ、EXPORT を再選択なしで書き出せるようにする。
  //    一致しないレコードは無視し、消さない (次の保存で上書きされる)。
  //    既に同じ便の保持がある場合 (手動選択済み等) はそちらを優先する。
  useEffect(() => {
    if (!navlogData) return;
    if (navlogData.originalPdfBytes && navlogData.originalPdfBytes.length > 0) return;
    const currentLoadId = navlogData.loadId ?? null;
    let cancelled = false;
    (async () => {
        try {
            const record = await cfpPdfIdbLoad();
            if (cancelled) return;
            const restored = cfpPdfRestoreDecision(record, currentLoadId);
            if (!restored) return;
            setExportPdfCache(prev => {
                if (prev && prev.bytes && prev.bytes.length > 0 && cfpPdfLoadIdMatches(prev.loadId, currentLoadId)) return prev;
                return restored;
            });
        } catch (e) {
            // IndexedDB が使えない環境では従来の手動選択フローにフォールバックする。
        }
    })();
    return () => { cancelled = true; };
  }, [navlogData]);

  useEffect(() => {
    const saved = localStorage.getItem('navlogFlightDataBackup');
    if (saved) {
        try {
            const parsed = JSON.parse(saved);
            // バックアップは「現在の便のもの」と確認できた場合のみ復元する。
            // v4 のガードは isNew=false（アプリ再起動後のセッション復元）を無条件に
            // 通していたため、「別タブで新NAVLOGを読込（NavlogView未表示のまま
            // バックアップは旧便のものが残る）→ アプリ再起動 → NAVLOGタブを開く」
            // という順序で、旧便の TAKEOFF TIME / actuals が新便に復元されてしまう
            // 穴が残っていた。同一性の判定は次の優先順位で行う：
            //   1) loadId が両側にあれば、isNew の真偽によらず一致が必須
            //      （セッション復元でも loadId は保持される： App 側は parse 時に
            //       loadId を付与し、保存時に落とすのは PDF 実体と座標のみ）
            //   2) loadId で確定できない場合（旧バージョンのバックアップ等）は、
            //      便名・出発地・到着地・日付が全て一致すれば同一便とみなす
            //   3) どちらの識別情報も両側に無い場合のみ、従来通り復元を許可する
            const backupLoadId = parsed.loadId ?? null;
            const currentLoadId = navlogData ? (navlogData.loadId ?? null) : null;
            let backupMatchesCurrent;
            if (!navlogData) {
                backupMatchesCurrent = true;
            } else if (backupLoadId !== null && currentLoadId !== null) {
                backupMatchesCurrent = backupLoadId === currentLoadId;
            } else {
                const idPairs = [
                    [parsed.flightNo, navlogData.fNo],
                    [parsed.parsedDepIcao, navlogData.depIcao],
                    [parsed.parsedDestIcao, navlogData.destIcao],
                    [parsed.parsedDate, navlogData.pDate],
                ];
                const comparable = idPairs.filter(([b, c]) => b && c);
                if (comparable.length > 0) {
                    backupMatchesCurrent = comparable.every(([b, c]) => String(b) === String(c));
                } else if (backupLoadId !== null || currentLoadId !== null) {
                    // 片側だけ loadId があり副次情報でも照合できない場合は、
                    // 別便の可能性を排除できないので復元しない。
                    backupMatchesCurrent = false;
                } else {
                    backupMatchesCurrent = true;
                }
            }
            if (backupMatchesCurrent) {
                if (parsed.actuals) setActuals(parsed.actuals);
                if (parsed.takeoffTime) setTakeoffTime(parsed.takeoffTime);
                if (parsed.activeAlerts) setActiveAlerts(parsed.activeAlerts);
                if (parsed.triggeredAlerts) setTriggeredAlerts(parsed.triggeredAlerts);
            } else if (navlogData) {
                // 別便のバックアップは適用しない。現在のNAVLOGのデフォルトに戻す
                // （TAKEOFF TIME = STD + AVG TAXI OUT、actuals は空）。
                setActuals({});
                if (navlogData.stdH !== undefined && navlogData.stdM !== undefined && !isNaN(navlogData.stdH) && !isNaN(navlogData.stdM)) {
                    const taxiOut = navlogData.pTaxiOut !== undefined && !isNaN(navlogData.pTaxiOut) ? navlogData.pTaxiOut : 20;
                    const defaultToMins = (navlogData.stdH * 60 + navlogData.stdM + taxiOut) % 1440;
                    setTakeoffTime(minutesToTime(defaultToMins));
                } else {
                    setTakeoffTime('');
                }
            }
            if (!navlogData) {
                if (parsed.flightPlan) setFlightPlan(parsed.flightPlan);
                if (parsed.flightNo) setFlightNo(parsed.flightNo);
                if (parsed.routeInfo) setRouteInfo(parsed.routeInfo);
                if (parsed.parsedDepIcao) setParsedDepIcao(parsed.parsedDepIcao);
                if (parsed.parsedReg) setParsedReg(parsed.parsedReg);
                if (parsed.parsedPzfw) setParsedPzfw(parsed.parsedPzfw);
                
                if (parsed.parsedTaxiOut !== undefined) setParsedTaxiOut(parsed.parsedTaxiOut);
                if (parsed.parsedTaxiIn !== undefined) setParsedTaxiIn(parsed.parsedTaxiIn);

                if (parsed.parsedDate) setParsedDate(parsed.parsedDate);
                if (parsed.parsedSta) setParsedSta(parsed.parsedSta);
                if (parsed.parsedDestIcao) setParsedDestIcao(parsed.parsedDestIcao);
                if (parsed.parsedEtopsInfo !== undefined) setParsedEtopsInfo(parsed.parsedEtopsInfo);
                if (parsed.parsedEetList) setParsedEetList(parsed.parsedEetList);
                
                if (parsed.flightPlan && parsed.flightPlan.length > 0) {
                    const destWp = parsed.flightPlan[parsed.flightPlan.length - 1];
                    if (destWp.ctme > 0) {
                        const h = Math.floor(destWp.ctme / 60);
                        const m = destWp.ctme % 60;
                        setFlightTimeStr(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
                    }
                }
            }
        } catch(e) {}
    }
  }, []);

  useEffect(() => {
    try {
        const backup = { loadId: navlogData?.loadId ?? null, flightPlan, actuals, flightNo, routeInfo, parsedDepIcao, parsedReg, parsedPzfw, parsedTaxiOut, parsedTaxiIn, parsedDate, parsedSta, parsedDestIcao, takeoffTime, parsedEtopsInfo, activeAlerts, triggeredAlerts, parsedEetList };
        localStorage.setItem('navlogFlightDataBackup', JSON.stringify(backup));
    } catch (e) {}
  }, [flightPlan, actuals, flightNo, routeInfo, parsedDepIcao, parsedReg, parsedPzfw, parsedTaxiOut, parsedTaxiIn, parsedDate, parsedSta, parsedDestIcao, takeoffTime, parsedEtopsInfo, activeAlerts, triggeredAlerts, parsedEetList]);

  const toggleAlert = (wp) => {
      if (window.navigator && window.navigator.vibrate) window.navigator.vibrate(50);
      
      let targetEtoMs = null;
      const rowData = calculatedData.flightData.find(r => r.wp === wp);
      if (rowData && rowData.revisedEtoStr && rowData.revisedEtoStr !== "----") {
          const etoMins = timeToMinutes(rowData.revisedEtoStr);
          if (etoMins !== null) {
              const now = new Date();
              const currentMins = now.getUTCHours() * 60 + now.getUTCMinutes();
              let diff = etoMins - currentMins;
              if (diff < -720) diff += 1440;
              if (diff > 720) diff -= 1440;
              
              if (diff > 0) {
                  const targetDate = new Date(Date.UTC(
                      now.getUTCFullYear(),
                      now.getUTCMonth(),
                      now.getUTCDate(),
                      Math.floor(etoMins / 60),
                      etoMins % 60,
                      0, 0
                  ));
                  
                  const rawDiff = etoMins - currentMins;
                  if (rawDiff < -720) {
                      targetDate.setUTCDate(targetDate.getUTCDate() + 1);
                  } else if (rawDiff > 720) {
                      targetDate.setUTCDate(targetDate.getUTCDate() - 1);
                  }
                  
                  targetEtoMs = targetDate.getTime();
              }
          }
      }

      setActiveAlerts(prev => {
          const next = { ...prev };
          if (next[wp]) {
              delete next[wp];
              window.dispatchEvent(new CustomEvent('show-toast', { detail: `${wp} の通過通知を解除しました` }));
          } else {
              next[wp] = true;
              window.dispatchEvent(new CustomEvent('show-toast', { detail: `${wp} の通過通知をセットしました` }));
              
              if (targetEtoMs !== null) {
                  setTimeout(() => setTimerPopupData({ wpName: wp, targetEtoMs }), 50);
              }
          }
          return next;
      });
  };

  const handlePointerDown = (e, wp) => {
      holdTimeout.current = setTimeout(() => {
          toggleAlert(wp);
          holdTimeout.current = null;
      }, 600);
  };

  const handlePointerUpOrLeave = () => {
      if (holdTimeout.current) {
          clearTimeout(holdTimeout.current);
          holdTimeout.current = null;
      }
  };

  useEffect(() => {
      if (!calculatedData || !calculatedData.flightData || calculatedData.flightData.length === 0) return;
      
      const now = new Date();
      const currentMins = now.getUTCHours() * 60 + now.getUTCMinutes();
      
      let shouldVibrate = false;
      let newPopupWp = popupWp;

      calculatedData.flightData.forEach(row => {
          if (activeAlerts[row.wp] && !row.ato && row.revisedEtoStr && row.revisedEtoStr !== "----") {
              const etoMins = timeToMinutes(row.revisedEtoStr);
              if (etoMins !== null) {
                  let diff = currentMins - etoMins;
                  if (diff < -720) diff += 1440;
                  if (diff > 720) diff -= 1440;
                  
                  if (diff >= 0 && diff <= 5 && !triggeredAlerts[row.wp]) {
                      setTriggeredAlerts(prev => ({...prev, [row.wp]: true}));
                      newPopupWp = row.wp;
                      shouldVibrate = true;
                  }
              }
          }
      });
      
      if (newPopupWp !== popupWp) {
          setPopupWp(newPopupWp);
      }
      if (shouldVibrate && window.navigator && window.navigator.vibrate) {
          window.navigator.vibrate([200, 100, 200, 100, 200]);
      }
  }, [currentUtcMins, calculatedData, activeAlerts, triggeredAlerts, popupWp]);

  const handleUpdateActual = (wp, field, value) => {
    setActuals(prev => ({ ...prev, [wp]: { ...prev[wp], [field]: value } }));
    if (field === 'ato' && value !== "") {
        setActiveAlerts(prev => { 
            if(!prev[wp]) return prev;
            const n = {...prev}; delete n[wp]; return n; 
        });
        setTriggeredAlerts(prev => { 
            if(!prev[wp]) return prev;
            const n = {...prev}; delete n[wp]; return n; 
        });
    }
  };

  const handleSyncData = (importedData) => {
    setActuals(prev => {
        const merged = { ...prev };
        for (const wp in importedData) {
            if (!merged[wp]) merged[wp] = {};
            if (importedData[wp].ato) merged[wp].ato = importedData[wp].ato;
            if (importedData[wp].afob) merged[wp].afob = importedData[wp].afob;
            if (importedData[wp].actAlt) merged[wp].actAlt = importedData[wp].actAlt;
            if (importedData[wp].actTmp) merged[wp].actTmp = importedData[wp].actTmp;
            if (importedData[wp].actWind) merged[wp].actWind = importedData[wp].actWind;
            if (importedData[wp].memo) merged[wp].memo = importedData[wp].memo;

            if (importedData[wp].ato) {
                setActiveAlerts(a => { const n = {...a}; delete n[wp]; return n; });
                setTriggeredAlerts(t => { const n = {...t}; delete n[wp]; return n; });
            }
        }
        return merged;
    });
  };

  // 元の STD/STA の保存・引き当て (2026-11-28 fixed-v35): 通常版では
  // 現在の STD/STA を保存し、改訂版 (ETD/ETA) では保存済みを引き当てる。
  const schedKey = (flightNo && parsedDate && parsedDepIcao && parsedDestIcao)
      ? [flightNo, parsedDate, parsedDepIcao, parsedDestIcao].join('|') : null;
  const isEtdMode = !!(navlogData && navlogData.depTimeLabel === 'ETD');
  useEffect(() => { setSchedTimes(null); }, [schedKey]);
  useEffect(() => {
      if (!schedKey || !navlogData) return;
      if (navlogData.depTimeLabel === 'ETD') {
          let alive = true;
          schedIdbLoad(schedKey).then((rec) => {
              if (alive && rec && rec.std && rec.sta) setSchedTimes({ std: rec.std, sta: rec.sta });
          });
          return () => { alive = false; };
      }
      if (navlogData.stdH !== undefined && navlogData.stdM !== undefined && navlogData.staH !== undefined && navlogData.staM !== undefined) {
          const p2 = (n) => String(n).padStart(2, '0');
          schedIdbSave(schedKey, {
              std: `${p2(navlogData.stdH)}${p2(navlogData.stdM)}`,
              sta: `${p2(navlogData.staH)}${p2(navlogData.staM)}`,
          });
      }
  }, [schedKey, navlogData]);
  const handleSchedSave = (std, sta) => {
      setSchedTimes({ std, sta });
      if (schedKey) schedIdbSave(schedKey, { std, sta });
      setIsSchedInputOpen(false);
  };

  // アプリ内テンキー (2026-11-29 fixed-v38): NAVLOG の行入力 (ATO / FUEL /
  // ALT / TMP / WND) は OS キーボードではなく自前のテンキーで統一する。
  const [padTarget, setPadTarget] = useState(null); // { wp, field, label, transferBlank, fromAto }
  const [padValue, setPadValue] = useState("");
  const openPad = (wp, field, label, value, transferBlank) => { setPadTarget({ wp, field, label, transferBlank: !!transferBlank, fromAto: field === 'ato' }); setPadValue(value || ""); };
  const closePad = () => {
      if (padTarget && padTarget.field === 'ato' && padValue) setTimeout(() => scrollToCurrentFix(), 300);
      setPadTarget(null);
  };
  // 順送り入力 (2026-12-14 本人希望): ATO → FUEL → ALT → TMP → WND の順に右へ移る。
  // 移管高度で ALT/TMP/WND が消えている行では FUEL で終わる。
  const PAD_SEQUENCE = [
      { field: 'ato', label: 'ATO' },
      { field: 'afob', label: 'FUEL' },
      { field: 'actAlt', label: 'ALT' },
      { field: 'actTmp', label: 'TMP' },
      { field: 'actWind', label: 'WND' },
  ];
  const padSequenceFor = (target) => (target && target.transferBlank ? PAD_SEQUENCE.slice(0, 2) : PAD_SEQUENCE);
  // 入力中の欄を明るい枠で示す (2026-12-14 本人希望: 順送りで枠が移るのが分かるように)
  const padHighlight = (wp, field) => (padTarget && padTarget.wp === wp && padTarget.field === field)
      ? ' shadow-[0_0_0_2px_rgba(147,197,253,1),0_0_16px_rgba(96,165,250,0.95)]'
      : '';
  const advancePad = () => {
      if (!padTarget || padTarget.field === 'takeoff') { closePad(); return; }
      const seq = padSequenceFor(padTarget);
      const idx = seq.findIndex(s => s.field === padTarget.field);
      const next = idx >= 0 ? seq[idx + 1] : null;
      if (!next) {
          const shouldScroll = padTarget.fromAto;
          setPadTarget(null);
          if (shouldScroll) setTimeout(() => scrollToCurrentFix(), 300);
          return;
      }
      const row = ((calculatedData && calculatedData.flightData) || []).find(r => r.wp === padTarget.wp);
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      setPadTarget({ ...padTarget, field: next.field, label: next.label });
      setPadValue(row ? (row[next.field] || "") : "");
  };
  const padApply = (next) => { setPadValue(next); if (!padTarget) return; if (padTarget.field === 'takeoff') setTakeoffTime(next); else handleUpdateActual(padTarget.wp, padTarget.field, next); };
  const padKey = (key) => {
      if (!padTarget) return;
      const f = padTarget.field;
      const v = padValue;
      if (key === 'now') {
        if (f === 'ato') {
          const d = new Date();
          padApply(String(d.getUTCHours()).padStart(2, '0') + String(d.getUTCMinutes()).padStart(2, '0'));
          advancePad();
        }
        return;
      }
      if (key === 'done') { advancePad(); return; }
      if (key === 'clear') { padApply(""); return; }
      if (key === 'bs') {
          if (f === 'actWind') { const d = v.replace(/[^0-9]/g, '').slice(0, -1); padApply(d.length > 3 ? `${d.slice(0, 3)}/${d.slice(3)}` : d); }
          else padApply(v.slice(0, -1));
          return;
      }
      if (f === 'ato' || f === 'takeoff') { if (/^\d$/.test(key)) padApply((v + key).slice(0, 4)); return; }
      if (f === 'afob') {
          if (/^\d$/.test(key)) padApply((v + key).slice(0, 6));
          else if (key === '.' && !v.includes('.')) padApply(v === "" ? "0." : v + ".");
          return;
      }
      if (f === 'actAlt') { if (/^\d$/.test(key)) padApply((v + key).slice(0, 5)); return; }
      if (f === 'actTmp') {
          if (key === '-') { padApply(v.startsWith('-') ? v.slice(1) : '-' + v); return; }
          if (/^\d$/.test(key)) { const sign = v.startsWith('-') ? '-' : ''; const d = v.replace(/[^0-9]/g, ''); padApply(sign + (d + key).slice(0, 3)); }
          return;
      }
      if (f === 'actWind') {
          const d = v.replace(/[^0-9]/g, '');
          if (/^\d$/.test(key)) { const nd = (d + key).slice(0, 6); padApply(nd.length > 3 ? `${nd.slice(0, 3)}/${nd.slice(3)}` : nd); }
          else if (key === '/' && d.length >= 1 && d.length <= 3) padApply(d.padStart(3, '0') + '/');
          return;
      }
  };
  const padExtraKey = padTarget ? (padTarget.field === 'actTmp' ? '-' : padTarget.field === 'actWind' ? '/' : padTarget.field === 'afob' ? '.' : null) : null;

  useEffect(() => {
    if (parsedDepIcao && navlogData && navlogData.stdH !== undefined && navlogData.stdM !== undefined && parsedDate) {
        try {
            const day = parseInt(parsedDate.substring(0, 2), 10);
            const monthMap = {JAN:0, FEB:1, MAR:2, APR:3, MAY:4, JUN:5, JUL:6, AUG:7, SEP:8, OCT:9, NOV:10, DEC:11};
            const monthStr = parsedDate.substring(2, 5).toUpperCase();
            const mon = monthMap[monthStr] !== undefined ? monthMap[monthStr] : 0;
            const yy = 2000 + parseInt(parsedDate.substring(5, 7), 10);

            const utcDate = new Date(Date.UTC(yy, mon, day, navlogData.stdH, navlogData.stdM));
            
            if (!isNaN(utcDate.getTime())) {
                const tz = getLocalTimeZone(parsedDepIcao);
                const localTimeStr = new Intl.DateTimeFormat('en-GB', {
                    timeZone: tz,
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false
                }).format(utcDate);
                setLocalStd(localTimeStr.replace(':', ''));
            } else {
                setLocalStd("");
            }
        } catch(e) {
            setLocalStd("");
        }
    }
  }, [navlogData, parsedDate, parsedDepIcao]);

  useEffect(() => {
    if (parsedDestIcao && parsedSta && parsedSta.length === 4 && parsedDate) {
      try {
        const hours = parsedSta.substring(0, 2);
        const mins = parsedSta.substring(2, 4);
        const day = parsedDate.substring(0, 2);
        const monthMap = {JAN:0, FEB:1, MAR:2, APR:3, MAY:4, JUN:5, JUL:6, AUG:7, SEP:8, OCT:9, NOV:10, DEC:11};
        const monthStr = parsedDate.substring(2, 5).toUpperCase();
        const mon = monthMap[monthStr] !== undefined ? monthMap[monthStr] : 0;
        const yy = 2000 + parseInt(parsedDate.substring(5, 7), 10);

        const utcDate = new Date(Date.UTC(yy, mon, day, parseInt(hours, 10), parseInt(mins, 10)));
        
        if (!isNaN(utcDate.getTime())) {
          const tz = getLocalTimeZone(parsedDestIcao);
          const localTimeStr = new Intl.DateTimeFormat('en-GB', {
            timeZone: tz,
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
          }).format(utcDate);
          setLocalSta(localTimeStr.replace(':', ''));
        } else {
          setLocalSta("");
        }
      } catch(e) {
        setLocalSta("");
      }
    } else {
        setLocalSta("");
    }
  }, [parsedSta, parsedDate, parsedDestIcao]);

  // 元の STA の現地時刻換算 (2026-11-28 fixed-v37): localSta と同じ方法で
  // 到着空港のタイムゾーンに換算する。
  useEffect(() => {
    const sta = schedTimes && schedTimes.sta;
    if (parsedDestIcao && sta && sta.length === 4 && parsedDate) {
      try {
        const day = parsedDate.substring(0, 2);
        const monthMap = {JAN:0, FEB:1, MAR:2, APR:3, MAY:4, JUN:5, JUL:6, AUG:7, SEP:8, OCT:9, NOV:10, DEC:11};
        const monthStr = parsedDate.substring(2, 5).toUpperCase();
        const mon = monthMap[monthStr] !== undefined ? monthMap[monthStr] : 0;
        const yy = 2000 + parseInt(parsedDate.substring(5, 7), 10);
        const utcDate = new Date(Date.UTC(yy, mon, day, parseInt(sta.substring(0, 2), 10), parseInt(sta.substring(2, 4), 10)));
        if (!isNaN(utcDate.getTime())) {
          const tz = getLocalTimeZone(parsedDestIcao);
          const localTimeStr = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(utcDate);
          setLocalSchedSta(localTimeStr.replace(':', ''));
        } else setLocalSchedSta("");
      } catch (e) { setLocalSchedSta(""); }
    } else setLocalSchedSta("");
  }, [schedTimes, parsedDate, parsedDestIcao]);

  useEffect(() => {
    let isMounted = true;
    if (!parsedDestIcao || !parsedDate || calculatedData.estBlockInMins === null) {
        setDestWeather(null);
        setLastFetchedBlockInMins(null);
        setLastFetchedDestIcao(null);
        setLastFetchedDate(null);
        return;
    }

    // ▼ 到着地または日付が前回取得時と変わっていたら、前便の天気を即座に無効化する。
    //    （従来は destWeather が残り続け、新しい到着地のラベルの下に前便の気温が
    //      表示されてしまう不具合があったため）
    if (destWeather !== null && lastFetchedDestIcao !== null && (lastFetchedDestIcao !== parsedDestIcao || lastFetchedDate !== parsedDate)) {
        setDestWeather(null);
    }

    const currentBlockInMins = calculatedData.estBlockInMins;

    if (lastFetchedDestIcao === parsedDestIcao && lastFetchedDate === parsedDate && lastFetchedBlockInMins !== null && destWeather !== null) {
        let diff = Math.abs(currentBlockInMins - lastFetchedBlockInMins);
        if (diff > 720) diff = 1440 - diff;
        
        if (diff < 60) {
            return;
        }
    }

    const WX_CACHE_KEY = 'efb_wx_cache_v2';

    const fetchWeather = async () => {
        try {
            const day = parseInt(parsedDate.substring(0, 2), 10);
            const monthMap = {JAN:0, FEB:1, MAR:2, APR:3, MAY:4, JUN:5, JUL:6, AUG:7, SEP:8, OCT:9, NOV:10, DEC:11};
            const mon = monthMap[parsedDate.substring(2, 5).toUpperCase()] || 0;
            const yy = 2000 + parseInt(parsedDate.substring(5, 7), 10);
            
            const h = Math.floor(currentBlockInMins / 60) % 24;
            const m = currentBlockInMins % 60;
            const utcDateBlk = new Date(Date.UTC(yy, mon, day, h, m));
            if (currentBlockInMins >= 24 * 60) {
                utcDateBlk.setUTCDate(utcDateBlk.getUTCDate() + Math.floor(currentBlockInMins / (24 * 60)));
            }

            const targetY = utcDateBlk.getUTCFullYear();
            const targetM = String(utcDateBlk.getUTCMonth() + 1).padStart(2, '0');
            const targetD = String(utcDateBlk.getUTCDate()).padStart(2, '0');
            const targetH = String(utcDateBlk.getUTCHours()).padStart(2, '0');
            
            const cacheKeyStr = `${parsedDestIcao}_${targetY}-${targetM}-${targetD}T${targetH}:00`;
            const cacheRaw = localStorage.getItem(WX_CACHE_KEY);
            let wxCache = cacheRaw ? JSON.parse(cacheRaw) : {};
            const now = Date.now();

            if (wxCache[cacheKeyStr] && (now - wxCache[cacheKeyStr].timestamp < 3 * 3600 * 1000)) {
                if (isMounted) {
                    setDestWeather(wxCache[cacheKeyStr].data);
                    setLastFetchedBlockInMins(currentBlockInMins);
                    setLastFetchedDestIcao(parsedDestIcao);
                    setLastFetchedDate(parsedDate);
                }
                return;
            }

            let lat, lon;
            if (ICAO_COORDS[parsedDestIcao]) {
                lat = ICAO_COORDS[parsedDestIcao].lat;
                lon = ICAO_COORDS[parsedDestIcao].lon;
            } else {
                const awRes = await fetch(`https://aviationweather.gov/api/data/airport?ids=${parsedDestIcao}&format=json`);
                if (!awRes.ok) throw new Error("AviationWeather error");
                const awData = await awRes.json();
                if (!awData || awData.length === 0) throw new Error("Airport not found");
                lat = awData[0].lat;
                lon = awData[0].lon;
            }

            const omRes = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=temperature_2m,weather_code&timezone=UTC&past_days=7&forecast_days=14`);
            if (!omRes.ok) throw new Error("Open-Meteo error");
            const omData = await omRes.json();

            if (!isMounted) return;

            const targetMs = utcDateBlk.getTime();
            let bestIdx = -1;
            let minDiffMs = Infinity;

            if (omData.hourly && omData.hourly.time && omData.hourly.time.length > 0) {
                omData.hourly.time.forEach((tStr, idx) => {
                    const tMs = new Date(tStr + "Z").getTime();
                    const diffMs = Math.abs(tMs - targetMs);
                    if (diffMs < minDiffMs) {
                        minDiffMs = diffMs;
                        bestIdx = idx;
                    }
                });
            }

            if (bestIdx !== -1 && minDiffMs <= 3 * 3600 * 1000) {
                const rawTemp = omData.hourly.temperature_2m[bestIdx];
                if (rawTemp !== undefined && rawTemp !== null) {
                    const tempC = Math.round(rawTemp);
                    const tempF = Math.round((tempC * 9 / 5) + 32);
                    const wcode = omData.hourly.weather_code[bestIdx];
                    
                    const wmoInfo = WMO_CODES[wcode] || { title: "不明", icon: "☁️", color: "text-slate-300" };

                    const wxDataToSave = {
                        tempC: tempC > 0 ? `+${tempC}` : `${tempC}`,
                        tempF: tempF > 0 ? `+${tempF}` : `${tempF}`,
                        icon: wmoInfo.icon,
                        text: wmoInfo.title,
                        color: wmoInfo.color
                    };

                    wxCache[cacheKeyStr] = { data: wxDataToSave, timestamp: now };
                    localStorage.setItem(WX_CACHE_KEY, JSON.stringify(wxCache));

                    setDestWeather(wxDataToSave);
                    setLastFetchedBlockInMins(currentBlockInMins);
                    setLastFetchedDestIcao(parsedDestIcao);
                    setLastFetchedDate(parsedDate);
                } else {
                    setDestWeather(null);
                }
            } else {
                setDestWeather(null);
            }
        } catch (err) {
            if (isMounted) setDestWeather(null);
        }
    };

    fetchWeather();
    return () => { isMounted = false; };
  }, [parsedDestIcao, parsedDate, calculatedData.estBlockInMins, lastFetchedBlockInMins, lastFetchedDestIcao, lastFetchedDate, destWeather]);

  useEffect(() => {
    let newLocalBlockIn = "";
    let newLocalLdg = "";

    if (parsedDestIcao && parsedDate && (calculatedData.estBlockInMins !== null || calculatedData.estLandingTimeMins !== null)) {
      try {
        const day = parseInt(parsedDate.substring(0, 2), 10);
        const monthMap = {JAN:0, FEB:1, MAR:2, APR:3, MAY:4, JUN:5, JUL:6, AUG:7, SEP:8, OCT:9, NOV:10, DEC:11};
        const monthStr = parsedDate.substring(2, 5).toUpperCase();
        const mon = monthMap[monthStr] !== undefined ? monthMap[monthStr] : 0;
        const yy = 2000 + parseInt(parsedDate.substring(5, 7), 10);

        const tz = getLocalTimeZone(parsedDestIcao);
        const formatter = new Intl.DateTimeFormat('en-GB', {
          timeZone: tz,
          hour: '2-digit',
          minute: '2-digit',
          hour12: false
        });

        if (calculatedData.estBlockInMins !== null && calculatedData.estBlockInMins !== undefined) {
          const h = Math.floor(calculatedData.estBlockInMins / 60) % 24;
          const m = calculatedData.estBlockInMins % 60;
          
          const utcDateBlk = new Date(Date.UTC(yy, mon, day, h, m));
          
          if (calculatedData.estBlockInMins >= 24 * 60) {
              utcDateBlk.setUTCDate(utcDateBlk.getUTCDate() + Math.floor(calculatedData.estBlockInMins / (24 * 60)));
          }

          if (!isNaN(utcDateBlk.getTime())) {
            newLocalBlockIn = formatter.format(utcDateBlk).replace(':', '');
          }
        }

        if (calculatedData.estLandingTimeMins !== null && calculatedData.estLandingTimeMins !== undefined) {
          const hLdg = Math.floor(calculatedData.estLandingTimeMins / 60) % 24;
          const mLdg = calculatedData.estLandingTimeMins % 60;
          
          const utcDateLdg = new Date(Date.UTC(yy, mon, day, hLdg, mLdg));
          
          if (calculatedData.estLandingTimeMins >= 24 * 60) {
              utcDateLdg.setUTCDate(utcDateLdg.getUTCDate() + Math.floor(calculatedData.estLandingTimeMins / (24 * 60)));
          }

          if (!isNaN(utcDateLdg.getTime())) {
            newLocalLdg = formatter.format(utcDateLdg).replace(':', '');
          }
        }

      } catch(e) {
        // Ignore
      }
    }
    setLocalBlockIn(newLocalBlockIn);
    setLocalLdg(newLocalLdg);
  }, [parsedSta, parsedDate, parsedDestIcao, calculatedData.estBlockInMins, calculatedData.estLandingTimeMins]);

  const scrollToCurrentFix = () => {
    if (!takeoffTime || calculatedData.flightData.length === 0) return;
    const now = new Date();
    const currentUtcMins = now.getUTCHours() * 60 + now.getUTCMinutes();
    let targetIndex = -1;
    let minDiffMs = Infinity;

    calculatedData.flightData.forEach((row, idx) => {
      if (row.ato) return;
      const etoStr = row.revisedEtoStr;
      if (!etoStr || etoStr === "----") return;
      const etoMins = timeToMinutes(etoStr);
      if (etoMins === null) return;
      let diff = Math.abs(etoMins - currentUtcMins);
      if (diff > 720) diff = 1440 - diff;

      if (diff < minDiffMs) {
        minDiffMs = diff;
        targetIndex = idx;
      }
    });

    if (targetIndex === -1) {
      targetIndex = calculatedData.flightData.findIndex(row => !row.ato);
    }
    
    if (targetIndex !== -1 && rowRefs.current[targetIndex]) {
      const el = rowRefs.current[targetIndex];
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('bg-blue-600/30', 'transition-colors', 'duration-300');
      setTimeout(() => {
        if (el) { el.classList.remove('bg-blue-600/30'); el.classList.add('duration-1000'); }
      }, 2000);
    }
  };

  useEffect(() => {
    if (calculatedData.flightData.length > 0) {
      const timer = setTimeout(() => {
        scrollToCurrentFix();
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [navlogData?.loadId]);

  // ▼ PDF出力処理の実体
  const processAndDownloadPdf = async (originalBytes, textPositions) => {
      try {
          window.dispatchEvent(new CustomEvent('show-toast', { detail: 'PDFを作成しています...' }));

          const safeBytes = originalBytes instanceof Uint8Array 
              ? originalBytes 
              : new Uint8Array(originalBytes);

          const pdfDoc = await PDFDocument.load(safeBytes);
          const helveticaFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
          const pages = pdfDoc.getPages();

          // ▼ 列のX座標は、表のヘッダー行（(WP)POS を含む行）の実測位置から取得する。
          //    WAYPOINT名は LAT/LONG 列（x≈163.8）にあるため、従来の x < 150 条件では
          //    本表の行が1件も一致せず、何も書き込まれなかった。
          const headerItem = textPositions.find(p => p.str === '(WP)POS');
          const headerItems = headerItem
              ? textPositions.filter(p => p.page === headerItem.page && Math.abs(p.y - headerItem.y) <= 16)
              : [];
          const colX = (names, fallback) => {
              const hit = headerItems.find(p => names.includes(p.str));
              return hit ? hit.x : fallback;
          };
          const NAME_X = colX(['LAT/LONG'], 163.8);
          const ATO_X  = colX(['ATO'], 253.8);
          const ALT_X  = colX(['ALT'], 311.7) + 13; // 高度は様式に印刷された「FL」の右隣に書き込む（+13pt）
          const RMG_X  = colX(['RMG', 'FUEL'], 350.3);
          const TMP_X  = colX(['SAT', 'TMP'], 388.9) + 8; // 気温は列位置より少し右に寄せて書き込む（+8pt）
          const WND_X  = colX(['SPOT', 'ZWIND'], 414.6);

          // ▼ 対象は本表のあるページ範囲（(RDIS) のページ 〜 (0000) のページ）のみ。
          //    従来のインデックス範囲では、出発地EDDFの行が (RDIS) の直前に並ぶため
          //    EDDFだけ範囲外になっていた。
          const rdisItem = textPositions.find(p => p.str.includes('(RDIS)'));
          const zeroItem = textPositions.find(p => p.str.includes('(0000)'));
          const firstTablePage = rdisItem ? rdisItem.page : 0;
          const lastTablePage = zeroItem ? zeroItem.page : Number.MAX_SAFE_INTEGER;

          // ▼ 書き込む文字はすべて赤に統一する
          const EXPORT_COLOR = rgb(1, 0, 0);

          for (const [wp, actualData] of Object.entries(actuals)) {
              if (!actualData.ato && !actualData.afob && !actualData.actAlt && !actualData.actTmp && !actualData.actWind) continue;

              // Waypoint名の完全一致 ＋ 名前列（LAT/LONG列）のX ＋ 本表ページ範囲内のみを抽出
              const wpPos = textPositions.find(p =>
                  p.str === wp &&
                  Math.abs(p.x - NAME_X) <= 8 &&
                  p.page >= firstTablePage && p.page <= lastTablePage
              );

              if (wpPos && pages[wpPos.page]) {
                  const page = pages[wpPos.page];
                  const drawY = wpPos.y - 2;

                  if (actualData.ato) {
                      page.drawText(actualData.ato, {
                          x: ATO_X, // ATO列
                          y: drawY,
                          size: 9,
                          font: helveticaFont,
                          color: EXPORT_COLOR
                      });
                  }
                  if (actualData.actAlt && !transferBlankWpSet.has(wp)) {
                      // 高度は「FL」を付けず数字のみ書き込む（例: FL310 → 310）
                      const altText = String(actualData.actAlt).trim().replace(/^FL/i, '');
                      if (altText) {
                          page.drawText(altText, {
                              x: ALT_X, // ALT/FL列（印刷済み「FL」の右隣、+13pt右寄せ済み）
                              y: drawY,
                              size: 9,
                              font: helveticaFont,
                              color: EXPORT_COLOR
                          });
                      }
                  }
                  if (actualData.afob) {
                      page.drawText(actualData.afob, {
                          x: RMG_X, // RMG(AFOB)列
                          y: drawY,
                          size: 9,
                          font: helveticaFont,
                          color: EXPORT_COLOR
                      });
                  }
                  if (actualData.actTmp && !transferBlankWpSet.has(wp)) {
                      // 気温はマイナス符号を付けずに書き込む（例: -48 → 48）
                      const tmpText = String(actualData.actTmp).trim().replace(/^[-−]/, '');
                      if (tmpText) {
                          page.drawText(tmpText, {
                              x: TMP_X, // SAT/TMP列（+8pt右寄せ済み）
                              y: drawY,
                              size: 9,
                              font: helveticaFont,
                              color: EXPORT_COLOR
                          });
                      }
                  }
                  if (actualData.actWind && !transferBlankWpSet.has(wp)) {
                      page.drawText(actualData.actWind, {
                          x: WND_X, // SPOT/ZWIND列
                          y: drawY,
                          size: 9,
                          font: helveticaFont,
                          color: EXPORT_COLOR
                      });
                  }
              }
          }

          const pdfOutputBytes = await pdfDoc.save();
          const blob = new Blob([pdfOutputBytes], { type: 'application/pdf' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${flightNo}_Navlog_Actual.pdf`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          
          window.dispatchEvent(new CustomEvent('show-toast', { detail: 'PDFの出力が完了しました' }));
      } catch (error) {
          console.error(error);
          window.dispatchEvent(new CustomEvent('show-toast', { detail: `PDFの出力に失敗: ${error.message}` }));
      }
  };

  // ▼ EXPORT 用: 選択された PDF が読み込み中の便と同一かを確認するための識別情報抽出
  //    (2026-11-15 fixed-v11)。便名・区間・日付は CFP のタイトル部に必ず印刷されるため、
  //    全文テキストからの正規表現で十分に安定する。便名はパーサと同じく ANA0215 → ANA215
  //    の形 (先行ゼロ除去) に正規化して比較する。
  const extractPdfIdentity = (fullText) => {
      const id = { fNo: null, dep: null, dest: null, date: null };
      if (!fullText) return id;
      const f = fullText.match(/\bANA\s?(\d{3,4})\b/i);
      if (f) id.fNo = 'ANA' + parseInt(f[1], 10);
      const r = fullText.match(/\b([A-Z]{4})\s*-\s*([A-Z]{4})\b/);
      if (r) { id.dep = r[1]; id.dest = r[2]; }
      const d = fullText.match(/\b(\d{2}(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\d{2})\b/i);
      if (d) id.date = d[1].toUpperCase();
      return id;
  };
  const normalizeFlightNo = (s) => {
      if (!s) return null;
      const m = String(s).match(/ANA\s?(\d+)/i);
      return m ? 'ANA' + parseInt(m[1], 10) : String(s).toUpperCase();
  };

  // ▼ 手動ファイル選択（フェールセーフ）
  const handleManualPdfSelect = async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      const showToast = (msg) => window.dispatchEvent(new CustomEvent('show-toast', { detail: msg }));
      const reader = new FileReader();
      reader.onload = async (event) => {
          try {
              const buffer = event.target.result;

              const pdfjsArray = new Uint8Array(buffer.slice(0));
              const originalArray = new Uint8Array(buffer.slice(0));

              const loadingTask = pdfjsLib.getDocument({
                  data: pdfjsArray
              });
              const pdf = await loadingTask.promise;

              let textPositions = [];
              let fullText = '';
              for (let i = 1; i <= pdf.numPages; i++) {
                  const page = await pdf.getPage(i);
                  const content = await page.getTextContent();
                  content.items.forEach(item => {
                      if (item && typeof item.str === 'string') {
                          fullText += item.str + ' ';
                          if (item.str.trim().length >= 3 && item.transform) {
                              textPositions.push({
                                  str: item.str.trim(),
                                  page: i - 1,
                                  x: item.transform[4],
                                  y: item.transform[5]
                              });
                          }
                      }
                  });
                  fullText += '\n';
              }

              // ▼ 同一便チェック (2026-11-15 fixed-v11): 選択した PDF の便名・出発地・
              //    到着地・日付を、読み込み中の便と比較する。食い違う場合は、どの項目が
              //    どう違うかを明示して中止する (別便の PDF への誤書き込み防止)。
              //    項目が PDF から読み取れない場合は比較不能として従来どおり進める。
              const pdfId = extractPdfIdentity(fullText);
              const diffs = [];
              if (pdfId.fNo && flightNo && pdfId.fNo !== normalizeFlightNo(flightNo)) diffs.push(`便名（読込中 ${flightNo} / PDF ${pdfId.fNo}）`);
              if (pdfId.dep && parsedDepIcao && pdfId.dep !== parsedDepIcao) diffs.push(`出発地（読込中 ${parsedDepIcao} / PDF ${pdfId.dep}）`);
              if (pdfId.dest && parsedDestIcao && pdfId.dest !== parsedDestIcao) diffs.push(`到着地（読込中 ${parsedDestIcao} / PDF ${pdfId.dest}）`);
              if (pdfId.date && parsedDate && pdfId.date !== parsedDate) diffs.push(`日付（読込中 ${parsedDate} / PDF ${pdfId.date}）`);
              if (diffs.length > 0) {
                  showToast(`選択したPDFが読み込み中の便と一致しません: ${diffs.join('、')}`);
                  return;
              }

              // ▼ 検証済みの PDF をセッション内保持する (2026-11-16 fixed-v12)。
              //    書き出し自体が失敗しても (書き込み処理の失敗など)、
              //    再 EXPORT でファイルを選ばずに再試行できるよう、書き出しの
              //    前に保持する。loadId は選択時点の読み込み中便のものを記録し、
              //    利用時に現在の便と一致することを確認する。
              setExportPdfCache({ loadId: navlogData?.loadId ?? null, bytes: originalArray, textPositions });

              // ▼ 再起動後も使えるよう IndexedDB へも永続化する (fixed-v13)。
              persistExportPdf(navlogData?.loadId ?? null, originalArray, textPositions);

              await processAndDownloadPdf(originalArray, textPositions);
          } catch (err) {
              console.error(err);
              showToast(`PDFの読み込みに失敗しました: ${err && err.message ? err.message : err}`);
          } finally {
              if (pdfExportInputRef.current) pdfExportInputRef.current.value = '';
          }
      };
      reader.readAsArrayBuffer(file);
  };

  const handleExportPDF = async () => {
      window.dispatchEvent(new CustomEvent('show-toast', { detail: 'PDF作成準備中...' }));

      let targetPdfBytes = navlogData?.originalPdfBytes;
      let targetTextPositions = navlogData?.textPositions;

      // ▼ フレッシュ読込時のバイト列が無い場合 (セッション復元後など) は、
      //    手動選択で保持した PDF を使う (2026-11-16 fixed-v12)。保持が現在の
      //    便のものであることは loadId で確認する: 両側にあれば一致が必須、
      //    片側だけにある場合は別便の可能性を排除できないため使わない
      //    (v5 の同一性ガードと同じ優先順位)。どちらにも無い場合のみ使用可。
      if ((!targetPdfBytes || targetPdfBytes.length === 0) && exportPdfCache) {
          const cacheLoadId = exportPdfCache.loadId ?? null;
          const currentLoadId = navlogData?.loadId ?? null;
          const idMatch = (cacheLoadId === null && currentLoadId === null)
              || (cacheLoadId !== null && cacheLoadId === currentLoadId);
          if (idMatch) {
              targetPdfBytes = exportPdfCache.bytes;
              targetTextPositions = exportPdfCache.textPositions;
          }
      }

      if (!targetPdfBytes || targetPdfBytes.length === 0) {
          if (pdfExportInputRef.current) {
              window.dispatchEvent(new CustomEvent('show-toast', { detail: '元データが見つかりません。ベースとなるPDFファイルを再度選択してください。' }));
              pdfExportInputRef.current.click();
          }
          return;
      }

      await processAndDownloadPdf(targetPdfBytes, targetTextPositions);
  };

  return (
    <div className="flex flex-col h-full w-full absolute inset-0 bg-[#05070a] text-[#cbd5e1] font-sans overflow-hidden rounded-xl border border-slate-700/50">
      
      <MemoModal 
        isOpen={memoModal.isOpen} 
        wpName={memoModal.wp} 
        initialMemo={memoModal.text} 
        onClose={() => setMemoModal({ ...memoModal, isOpen: false })} 
        onSave={(newText) => handleUpdateActual(memoModal.wp, 'memo', newText)}
      />

      <GraphModal 
        isOpen={isGraphOpen} 
        onClose={() => setIsGraphOpen(false)} 
        flightData={calculatedData.flightData}
      />

      <SyncModal 
        isOpen={isSyncModalOpen} 
        onClose={() => setIsSyncModalOpen(false)} 
        actuals={syncActuals}
        onSync={handleSyncData}
        showMessage={(msg) => window.dispatchEvent(new CustomEvent('show-toast', { detail: msg }))}
      />

      <DistCheckModal 
        isOpen={isDistCheckOpen}
        onClose={() => setIsDistCheckOpen(false)}
        flightData={calculatedData.flightData}
        depIcao={parsedDepIcao}
        destIcao={parsedDestIcao}
      />

      {padTarget && (
        <TenkeyPad label={padTarget.label} value={padValue} extraKey={padExtraKey}
          decimalField={padTarget.field === 'afob'} showNow={padTarget.field === 'ato'} onKey={padKey} onClose={closePad}
          doneLabel={(() => { const seq = padSequenceFor(padTarget); const i = seq.findIndex(s => s.field === padTarget.field); return i >= 0 && i < seq.length - 1 ? '次へ' : '完了'; })()} />
      )}
      <SchedInputModal
        isOpen={isSchedInputOpen}
        initialStd={schedTimes ? schedTimes.std : ''}
        initialSta={schedTimes ? schedTimes.sta : ''}
        onClose={() => setIsSchedInputOpen(false)}
        onSave={handleSchedSave}
      />

      <SkewTViewerModal
        pages={skewtPages}
        nightPages={skewtNightPages}
        index={skewtViewerIndex}
        onClose={() => setSkewtViewerIndex(null)}
        onNavigate={setSkewtViewerIndex}
      />

      {wxViewer !== null && (
        <WxViewerModal
          depIcao={jmaDepIcao}
          destIcao={jmaDestIcao}
          initialTab={wxViewer.tab}
          initialIcao={wxViewer.icao || null}
          autoRouteType={wxAutoRouteType}
          autoLonType={wxAutoLonType}
          autoFlCode={wxAutoFlCode}
          wxRecord={wxRecord}
          onClose={() => setWxViewer(null)}
        />
      )}

      <WpAlertModal 
        wpName={popupWp} 
        onClose={() => setPopupWp(null)} 
      />

      <TimerSuggestModal
        data={timerPopupData}
        onClose={() => setTimerPopupData(null)}
      />

      <input type="file" accept="application/pdf" className="hidden" ref={pdfExportInputRef} onChange={handleManualPdfSelect} />

      <header className="shrink-0 bg-gradient-to-r from-slate-900 via-[#131c2f] to-slate-900 border-b border-slate-700/80 px-2 py-2 shadow-lg z-20">
        <div className="max-w-[1400px] mx-auto flex flex-wrap justify-between items-center gap-2">
          
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1.5 mr-2">
                <div className="bg-blue-500/20 p-1 rounded border border-blue-500/30 shadow-inner">
                  <SafeIcon name="Map" className="w-3.5 h-3.5 text-blue-400"/>
                </div>
                <h1 className="text-base sm:text-lg font-black text-white uppercase tracking-wider leading-none drop-shadow-sm">
                  {flightNo}
                </h1>
            </div>
            
            <div className="flex gap-1.5 items-center font-mono flex-wrap">
                <span className="flex items-center gap-1 text-[11px] sm:text-xs font-black text-cyan-400 bg-cyan-500/10 px-1.5 py-0.5 rounded border border-cyan-500/30 tracking-wider">
                    <span>{jmaDepIcao || routeInfo}</span>
                    {JMA_TAF_AIRPORTS.has(jmaDepIcao) && (
                      <button type="button" onClick={() => setWxViewer({ tab: 'taf', icao: jmaDepIcao })} title={`${jmaDepIcao} 飛行場時系列予報（気象庁）`} aria-label={`${jmaDepIcao} 飛行場時系列予報`}
                        className="w-6 h-6 -my-0.5 flex items-center justify-center rounded text-orange-400 hover:bg-orange-500/20 hover:text-orange-300 transition-colors shrink-0">
                        <WindBarbIcon className="w-5 h-5 pointer-events-none" />
                      </button>
                    )}
                    <span className="text-cyan-600">-</span>
                    <span>{jmaDestIcao}</span>
                    {JMA_TAF_AIRPORTS.has(jmaDestIcao) && (
                      <button type="button" onClick={() => setWxViewer({ tab: 'taf', icao: jmaDestIcao })} title={`${jmaDestIcao} 飛行場時系列予報（気象庁）`} aria-label={`${jmaDestIcao} 飛行場時系列予報`}
                        className="w-6 h-6 -my-0.5 flex items-center justify-center rounded text-orange-400 hover:bg-orange-500/20 hover:text-orange-300 transition-colors shrink-0">
                        <WindBarbIcon className="w-5 h-5 pointer-events-none" />
                      </button>
                    )}
                </span>
                {flightTimeStr && <span className="text-[11px] sm:text-xs font-bold text-slate-300 bg-slate-800 border border-slate-600 rounded px-1.5 py-0.5">F/T: {flightTimeStr}</span>}
                <span className="text-[11px] sm:text-xs font-bold text-slate-300 bg-slate-800 border border-slate-600 rounded px-1.5 py-0.5">{parsedReg}</span>
                {parsedDate && <span className="text-[11px] sm:text-xs font-bold text-blue-300 bg-blue-900/40 border border-blue-500/40 rounded px-1.5 py-0.5">{parsedDate}</span>}
                <span className="text-[11px] sm:text-xs font-bold text-slate-300 bg-slate-800 border border-slate-600 rounded px-1.5 py-0.5">ZFW:{parsedPzfw}</span>
                <span className="text-[11px] sm:text-xs font-bold text-slate-300 bg-slate-800 border border-slate-600 rounded px-1.5 py-0.5">TAXI OUT/IN: {parsedTaxiOut}/{parsedTaxiIn}M</span>
                {transferPoints.map((tp) => (
                  <span key={tp.wp} title="管制移管高度" className="text-[11px] sm:text-xs font-black text-red-400 bg-red-500/10 border border-red-500/40 rounded px-1.5 py-0.5 whitespace-nowrap">{tp.wp} {tp.alt}</span>
                ))}
                {isEtdMode && !schedTimes && (
                  <button type="button" onClick={() => setIsSchedInputOpen(true)} title="元の STD/STA を手入力する"
                    className="text-[11px] sm:text-xs font-bold text-amber-300 bg-amber-500/10 border border-dashed border-amber-500/50 rounded px-1.5 py-0.5 whitespace-nowrap hover:bg-amber-500/20">STD/STAを入力</button>
                )}
            </div>
          </div>
          
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            
            <div className="flex items-center gap-2 bg-[#0f172a] px-2 py-1.5 rounded-lg border border-slate-700 shadow-inner">
              
              <div className="flex flex-col items-center px-1">
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider leading-none mb-1">{(navlogData && navlogData.depTimeLabel) || 'STD'}(Z/L)</span>
                <div className="flex items-center gap-1.5 h-4">
                  <span className="text-[13px] font-mono font-extrabold text-slate-300 leading-none">
                    {navlogData && navlogData.stdH !== undefined && navlogData.stdM !== undefined ? `${String(navlogData.stdH).padStart(2, '0')}${String(navlogData.stdM).padStart(2, '0')}` : "----"}
                  </span>
                  <span className="text-xs font-mono font-bold text-cyan-300/80 leading-none">({localStd || "----"})</span>
                </div>
                {isEtdMode && schedTimes && (
                  <button type="button" onClick={() => setIsSchedInputOpen(true)} title="元の STD（タップで修正）"
                    className="mt-1 text-[13px] font-mono font-extrabold text-slate-300 leading-none hover:text-white">STD {schedTimes.std}Z</button>
                )}
              </div>

              <div className="w-px h-6 bg-slate-700"></div>

              <div className="flex flex-col items-center px-1">
                <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider leading-none mb-1">Takeoff(Z)</label>
                <input 
                  type="text" 
                  readOnly
                  inputMode="none" 
                  lang="en"
                  autoCapitalize="none" 
                  autoCorrect="off" 
                  spellCheck={false}
                  placeholder="HHMM" 
                  value={takeoffTime} 
                  onChange={(e) => setTakeoffTime(e.target.value.replace(/[^0-9]/g, ''))} 
                  onFocus={() => openPad(null, 'takeoff', 'TAKEOFF (Z)', takeoffTime)}
                  className={`bg-slate-800 border border-slate-600 rounded px-1.5 py-0.5 text-[13px] font-mono font-black text-white text-center w-16 h-5 focus:outline-none focus:border-blue-500 transition-all${padHighlight(null, 'takeoff')}`} 
                />
              </div>

              <div className="w-px h-6 bg-slate-700"></div>

              <div className="flex flex-col items-center justify-center px-1 min-w-[90px]">
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider leading-none mb-1">ETA (Z/L)</span>
                <div className="flex flex-col w-full gap-0.5">
                    <div className="flex items-center justify-between gap-1 w-full">
                        <span className="text-[10px] text-slate-500 font-bold">LDG</span>
                        <div className="flex items-center gap-1">
                            <span className="text-[13px] font-mono font-extrabold text-white leading-none">{calculatedData.estLandingTimeStr || "----"}</span>
                            <span className="text-[11px] font-mono font-bold text-slate-300/80 leading-none">({localLdg || "----"})</span>
                        </div>
                    </div>
                    <div className="flex items-center justify-between gap-1 w-full">
                        <span className="text-[10px] text-slate-500 font-bold">BLK</span>
                        <div className="flex items-center gap-1">
                            <span className="text-[13px] font-mono font-extrabold text-amber-400 leading-none">{calculatedData.estBlockInStr || "----"}</span>
                            <span className="text-[11px] font-mono font-bold text-amber-200/80 leading-none">({localBlockIn || "----"})</span>
                        </div>
                    </div>
                </div>
              </div>

              <div className="w-px h-6 bg-slate-700"></div>

              <div className="flex flex-col items-center justify-center px-1 min-w-[80px]">
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider leading-none mb-1">{isEtdMode ? 'STA' : ((navlogData && navlogData.staTimeLabel) || 'STA')} (Z/L)</span>
                {isEtdMode ? (
                  <button type="button" onClick={() => setIsSchedInputOpen(true)} title="元の STA（タップで修正）" className="flex items-center gap-1 h-4">
                    <span className="text-[13px] font-mono font-extrabold text-slate-300 leading-none">{schedTimes ? schedTimes.sta : "----"}</span>
                    <span className="text-xs font-mono font-bold text-cyan-300/80 leading-none">({localSchedSta || "----"})</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-1 h-4">
                    <span className="text-[13px] font-mono font-extrabold text-slate-300 leading-none">{parsedSta || "----"}</span>
                    <span className="text-xs font-mono font-bold text-cyan-300/80 leading-none">({localSta || "----"})</span>
                  </div>
                )}
              </div>

              <div className="w-px h-6 bg-slate-700"></div>

              <div className="flex flex-col items-center justify-center px-2 min-w-[130px] shrink-0">
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider leading-none mb-1">{parsedDestIcao} WX</span>
                <div className="flex items-center justify-center w-full">
                  {destWeather && lastFetchedDestIcao === parsedDestIcao && lastFetchedDate === parsedDate ? (
                    <div className="flex items-center gap-1.5 whitespace-nowrap" title={destWeather.text}>
                      <span className="text-xl leading-none">{destWeather.icon}</span>
                      <span className={`text-[13px] font-mono font-bold ${destWeather.color}`}>
                        {destWeather.tempC}℃ <span className="text-[11px] opacity-80">({destWeather.tempF}℉)</span>
                      </span>
                    </div>
                  ) : (
                    <span className="text-[13px] font-mono font-bold text-slate-500">----</span>
                  )}
                </div>
              </div>

            </div>

            <div className="flex items-center gap-1.5 bg-[#0f172a] px-2 py-1.5 rounded-lg border border-slate-700 shadow-inner">
              <div className="flex flex-col items-center min-w-[45px] px-1">
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider leading-none mb-1">TIME DIFF</span>
                <span className={`text-[13px] font-mono font-extrabold leading-none flex items-center ${parseInt(calculatedData.latestAtoTimeDiffStr) > 0 ? 'text-red-400' : parseInt(calculatedData.latestAtoTimeDiffStr) < 0 ? 'text-green-400' : 'text-slate-200'}`}>
                    {calculatedData.latestAtoTimeDiffStr || "±0"}
                </span>
              </div>

              <div className="w-px h-6 bg-slate-700"></div>

              <div className="flex flex-col items-center min-w-[60px] px-1">
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider leading-none mb-1">FUEL DIFF</span>
                <div className="flex items-center gap-1 h-4">
                  {calculatedData.lastValidWpIndex !== -1 ? (
                    <span className={`text-[13px] font-mono font-extrabold leading-none ${calculatedData.totalBurnDiff >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                      {calculatedData.totalBurnDiff > 0 ? '+' : ''}{calculatedData.totalBurnDiff.toFixed(1)}
                    </span>
                  ) : (<span className="text-slate-500 font-mono text-[13px] font-bold leading-none">--.-</span>)}
                  
                  <button onClick={() => setIsGraphOpen(true)} className="bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded px-1 flex items-center justify-center transition-colors h-4" title="Trend Graph">
                    <span className="text-[11px] leading-none">📊</span>
                  </button>
                </div>
              </div>

              <div className="w-px h-6 bg-slate-700"></div>
              
              <div className="flex flex-col items-center px-1">
                 <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider leading-none mb-1">MAX ALT</span>
                 <div className="flex items-center bg-slate-900 rounded border border-slate-700 cursor-pointer overflow-hidden shadow-inner h-4" onClick={() => setIs15gLimit(!is15gLimit)}>
                    <div className={`px-1.5 h-full flex items-center text-[10px] font-black ${!is15gLimit ? 'bg-blue-600 text-white' : 'text-slate-500'}`}>1.3G</div>
                    <div className={`px-1.5 h-full flex items-center text-[10px] font-black ${is15gLimit ? 'bg-red-600 text-white' : 'text-slate-500'}`}>1.5G</div>
                 </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 ml-auto sm:ml-0">
                <button onClick={scrollToCurrentFix} className="bg-slate-700 hover:bg-indigo-600 border border-indigo-500/50 text-indigo-300 hover:text-white px-2 py-1.5 rounded text-[11px] font-black tracking-wider shadow-sm transition-colors flex items-center gap-1">
                    <SafeIcon name="MapPin" className="w-3 h-3" /> NOW
                </button>
                <button onClick={() => setIsDistCheckOpen(true)} className="bg-slate-700 hover:bg-sky-600 border border-sky-500/50 text-sky-300 hover:text-white px-2 py-1.5 rounded text-[11px] font-black tracking-wider shadow-sm transition-colors flex items-center gap-1">
                    <SafeIcon name="Ruler" className="w-3 h-3" /> DIST CK
                </button>
                <button onClick={() => setWxViewer({ tab: 'lc' })} className="bg-slate-700 hover:bg-orange-600 border border-orange-500/50 text-orange-300 hover:text-white px-2 py-1.5 rounded text-[11px] font-black tracking-wider shadow-sm transition-colors flex items-center gap-1">
                    <SafeIcon name="CloudSun" className="w-3 h-3" /> WX図
                </button>
                <button onClick={() => setIsSyncModalOpen(true)} className="bg-slate-700 hover:bg-emerald-600 border border-emerald-500/50 text-emerald-300 hover:text-white px-2 py-1.5 rounded text-[11px] font-black tracking-wider shadow-sm transition-colors flex items-center gap-1">
                    <SafeIcon name="RefreshCw" className="w-3 h-3" /> SYNC
                </button>
                <button onClick={handleExportPDF} className="bg-slate-700 hover:bg-blue-600 border border-blue-500/50 text-blue-300 hover:text-white px-2 py-1.5 rounded text-[11px] font-black tracking-wider shadow-sm transition-colors flex items-center gap-1">
                    <SafeIcon name="DownloadCloud" className="w-3 h-3" /> EXPORT
                </button>
            </div>

          </div>
        </div>

        {/* ETOPS Info Row */}
        <div className="max-w-[1400px] mx-auto mt-2 flex flex-wrap items-center gap-1.5 text-[12px] font-mono font-bold bg-slate-800/50 px-2 py-1 rounded border border-slate-700/50">
            <span className="text-slate-400">ETOPS:</span>
            {parsedEtopsInfo && parsedEtopsInfo.data ? (
                <div className="flex flex-wrap gap-1.5 items-center">
                    {parsedEtopsInfo.data.map((data, idx) => {
                        const etMins = timeToMinutes(data.et);
                        const revisedEt = etMins !== null ? minutesToTime((etMins + etopsTimeDiff + 1440 * 10) % 1440) : data.et;
                        const ltMins = timeToMinutes(data.lt);
                        const revisedLt = ltMins !== null ? minutesToTime((ltMins + etopsTimeDiff + 1440 * 10) % 1440) : data.lt;
                        
                        const isActive = activeEtopsAirport === data.airport;

                        let etpStr = "----";
                        if (data.endCtme !== Infinity && takeoffTime) {
                            const toMins = timeToMinutes(takeoffTime);
                            if (toMins !== null) {
                                const etpMins = toMins + data.endCtme + (calculatedData.latestAtoTimeDiff || 0);
                                etpStr = minutesToTime((etpMins + 1440 * 10) % 1440);
                            }
                        }

                        return (
                            <React.Fragment key={idx}>
                                <div className={`flex items-center gap-1.5 border px-2 py-0.5 rounded shadow-inner transition-colors duration-300 ${isActive ? 'bg-sky-800 border-sky-500 text-white' : 'bg-slate-900/90 border-slate-700 text-slate-300'}`}>
                                    <span className={`${isActive ? 'text-white' : 'text-sky-300'} font-extrabold text-[13px]`}>{data.airport}</span>
                                    <div className="flex items-center gap-0.5">
                                        <span className={`${isActive ? 'text-sky-200' : 'text-slate-500'} text-[10px] font-semibold`}>ET</span>
                                        <span className={`${isActive ? 'text-white' : 'text-slate-200'} font-bold text-[12px]`}>{revisedEt}</span>
                                    </div>
                                    <div className="flex items-center gap-0.5">
                                        <span className={`${isActive ? 'text-sky-200' : 'text-slate-500'} text-[10px] font-semibold`}>LT</span>
                                        <span className={`${isActive ? 'text-white' : 'text-slate-200'} font-bold text-[12px]`}>{revisedLt}</span>
                                    </div>
                                </div>
                                {idx < parsedEtopsInfo.data.length - 1 && (
                                    <div className="flex items-center gap-1 px-0.5">
                                        <SafeIcon name="ChevronRight" className="w-3 h-3 text-slate-600" />
                                        <div className="flex bg-slate-900/80 border border-slate-700 rounded px-1.5 py-0.5 items-center gap-1">
                                            <span className="text-[9px] text-amber-500/80 font-bold">ETP</span>
                                            <span className="text-[11px] text-amber-400 font-mono font-bold leading-none">{etpStr}</span>
                                        </div>
                                        <SafeIcon name="ChevronRight" className="w-3 h-3 text-slate-600" />
                                    </div>
                                )}
                            </React.Fragment>
                        );
                    })}
                </div>
            ) : (
                <span className="text-slate-500">NON ETOPS</span>
            )}
        </div>
      </header>

      <div className="flex-1 w-full relative overflow-hidden bg-slate-900/40 touch-pinch-zoom">
        <div className="absolute inset-0 overflow-auto custom-scrollbar p-1 flex justify-center touch-auto" style={{ touchAction: 'pan-x pan-y pinch-zoom' }}>
            <div className="w-full max-w-[1400px] min-w-[760px] pb-16 px-1">
              
              <div className="sticky top-0 z-30 bg-[#0f172a] border-b border-slate-700 shadow-md rounded-t-lg">
                <div className="flex p-1.5 font-black text-slate-400 text-[11px] text-center items-center leading-tight justify-between">
                  <div className="w-[175px] shrink-0 text-center">WAYPOINT</div>
                  <div className="w-[36px] shrink-0 text-teal-300">SKEWT</div>
                  <div className="w-[42px] text-cyan-400 shrink-0">GS<br/><span className="text-[9px] text-cyan-500">TAS</span></div>
                  <div className="w-[48px] text-slate-400 flex flex-col items-center justify-center shrink-0">
                    <span>CTME</span>
                    <span className="text-[9px] text-slate-500">RTME</span>
                  </div>
                  <div className="w-[62px] text-blue-300 shrink-0">ETO(Rev)<br/>ATO</div>
                  <div className="w-[24px] shrink-0 text-center">DIFF</div>
                  <div className="w-[48px] text-slate-500 shrink-0">PLN FOB</div>
                  <div className="w-[56px] text-green-300 shrink-0">RMG<br/><span className="text-[8.5px]">DIFF</span></div>
                  <div className="flex-1 flex justify-center min-w-[155px] max-w-[200px]">ACT(ALT/TMP/WND)</div>
                  <div className="w-[60px] text-purple-300 shrink-0">MAX ALT<br/><span className="text-[8.5px] text-slate-500">WT</span></div>
                  <div className="w-[32px] shrink-0">MEMO</div>
                </div>
              </div>
              
              {Array.isArray(skewtPages) && skewtPages.map((page, pi) => (
                page.kind === 'departure' && skewtMatch.pageToRow[pi] === -1 ? (
                    <button key={`skstrip-dep-${pi}`} onClick={() => setSkewtViewerIndex(pi)}
                        className="w-full flex items-center justify-center gap-2 py-1.5 mb-1 rounded-lg bg-teal-900/40 hover:bg-teal-800/50 border border-teal-700/60 text-teal-200 text-[11px] font-bold transition-colors">
                        <SafeIcon name="CloudRain" className="w-3.5 h-3.5" /> 出発地 {page.name} SKEW-T
                    </button>
                ) : null
              ))}

              <div className="divide-y divide-slate-800/80 bg-slate-900/60 rounded-b-lg border-x border-b border-slate-700/80">
                {calculatedData.flightData.map((row, idx) => {
                  const isTriggered = triggeredAlerts[row.wp] && !row.ato;
                  const isAlertActive = activeAlerts[row.wp];
                  const baseRowClass = "flex py-1.5 px-1 items-center hover:bg-slate-800/60 transition-colors group text-center gap-x-1 box-border justify-between";
                  const finalRowClass = isTriggered ? `${baseRowClass} bg-rose-900/30 shadow-[inset_4px_0_0_rgba(244,63,94,1)]` : baseRowClass;
                  
                  const toMins = calculatedData.takeoffMinutes !== null ? calculatedData.takeoffMinutes : 0;
                  const prevOriginalEto = idx > 0 ? calculatedData.flightData[idx - 1].originalEtoMins : -1;
                  const currentOriginalEto = row.originalEtoMins;
                  
                  const crossedFirs = parsedEetList.filter(fir => {
                      const firOriginalEto = toMins + fir.mins;
                      return firOriginalEto > prevOriginalEto && firOriginalEto <= currentOriginalEto;
                  });

                  // SKEWT 列の表示判定 (2026-11-15 fixed-v10): 生成済みの行は SK、
                  // 未生成で座標のある行は「+」(その地点だけ追加生成)、生成中は
                  // 「…」。プラン中ほどの空港名ダブり行 (出発/到着と同名) には
                  // 「+」を出さない (matcher の空港名ページ除外と同じ方針)。
                  const skewtHasPage = skewtMatch.rowToPage[idx] !== undefined;
                  let skewtCanAdd = false;
                  if (!skewtHasPage && typeof onRequestSkewtPoint === 'function') {
                      const coord = parseCoordString(row.latLon) || parseCoordString(row.wp);
                      const isMidAirportRow = (parsedDepIcao && row.wp === parsedDepIcao && idx !== 0)
                          || (parsedDestIcao && row.wp === parsedDestIcao && idx !== calculatedData.flightData.length - 1);
                      skewtCanAdd = !!coord && !(coord.lat === 0 && coord.lon === 0) && !isMidAirportRow;
                  }
                  // 管制移管高度 (2026-11-19 fixed-v21): 目的地の移管高度表に
                  // この行のウェイポイントがあれば、表示文字列を引く。
                  const transferAlt = findTransferAlt(parsedDestIcao, parsedDepIcao, row.wp);
                  const isTransferBlank = transferBlankFrom >= 0 && idx >= transferBlankFrom;
                  const skewtIsPending = skewtPendingRow === idx;
                  const handleSkewtAdd = () => {
                      if (skewtPendingRow !== null) return; // 生成中は他の行も受け付けない
                      setSkewtPendingRow(idx);
                      Promise.resolve(onRequestSkewtPoint({ name: row.wp, latLon: row.latLon || null, ctme: row.ctme, rowIndex: idx }))
                          .catch(() => {})
                          .finally(() => setSkewtPendingRow(null));
                  };

                  return (
                  <React.Fragment key={idx}>
                    {crossedFirs.map((fir, fIdx) => {
                        const revisedFirMins = (toMins + fir.mins + (row.appliedDiff || 0) + 1440 * 10) % 1440;
                        const revisedFirStr = minutesToTime(revisedFirMins);
                        const firName = FIR_NAMES[fir.fir];
                        const displayName = firName ? `${fir.fir}(${firName})` : fir.fir;
                        return (
                        <div key={`fir-${idx}-${fIdx}`} className="flex py-1.5 px-2 items-center bg-sky-900/20 border-y border-sky-800/40 justify-center w-full shadow-inner">
                            <span className="text-[11px] font-bold text-sky-300 tracking-[0.2em] uppercase">
                                Entering {displayName} FIR (EET {fir.timeStr.substring(0,2)}:{fir.timeStr.substring(2,4)} / ETO {revisedFirStr})
                            </span>
                        </div>
                        );
                    })}
                    <div ref={el => rowRefs.current[idx] = el} className={finalRowClass}>
                    
                    <div className="w-[175px] shrink-0 flex flex-col items-center justify-center">
                        <div 
                            className="w-full font-mono text-[15px] sm:text-[16px] font-black text-center text-slate-200 truncate flex items-center justify-center gap-1 select-none cursor-pointer px-1"
                            onPointerDown={(e) => handlePointerDown(e, row.wp)}
                            onPointerUp={handlePointerUpOrLeave}
                            onPointerLeave={handlePointerUpOrLeave}
                            onPointerCancel={handlePointerUpOrLeave}
                            onContextMenu={(e) => e.preventDefault()}
                            title="長押しで通過通知をセット/解除"
                        >
                            {row.wp}
                            {isAlertActive && (
                                <SafeIcon name="BellRing" className={`w-4 h-4 shrink-0 ${isTriggered ? 'text-rose-400 animate-bounce' : 'text-sky-400'}`} />
                            )}
                        </div>
                        {calculatedData.isNearestAirportEligible && row.nearestAirports && row.nearestAirports.length > 0 && (
                            <div className="w-full flex flex-wrap justify-center gap-0.5 mt-0.5 relative px-1">
                                {row.nearestAirports.map(apt => (
                                    <div key={apt.icao} className="relative group/apt flex items-center">
                                        <span className="text-[9px] sm:text-[10px] bg-slate-800 text-sky-300 font-bold px-1 py-0.5 rounded border border-slate-700 flex items-center gap-0.5 tracking-tighter cursor-default whitespace-nowrap">
                                            {apt.icao} <span className="text-slate-300 font-bold">{Math.round(apt.dist)}</span>
                                        </span>
                                        {apt.name && (
                                            <div className="absolute bottom-full mb-1.5 left-1/2 -translate-x-1/2 hidden group-hover/apt:block group-active/apt:block bg-slate-700/95 border border-slate-50 text-white text-[12px] font-normal px-2 py-1 rounded shadow-xl whitespace-nowrap z-50 pointer-events-none">
                                                {apt.name}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                    
                    <div className="w-[36px] shrink-0 flex items-center justify-center">
                        {skewtHasPage ? (
                            <button
                                onClick={() => setSkewtViewerIndex(skewtMatch.rowToPage[idx])}
                                className="px-1.5 py-1 rounded bg-teal-700/80 hover:bg-teal-600 border border-teal-500/60 text-white text-[10px] font-black leading-none shadow-sm transition-colors"
                                title={`${row.wp} の SKEW-T を表示`}
                            >SK</button>
                        ) : skewtCanAdd ? (
                            skewtIsPending ? (
                                <button disabled
                                    className="px-1.5 py-1 rounded bg-slate-800 border border-slate-600 text-slate-400 text-[10px] font-black leading-none cursor-wait opacity-70"
                                    title="SKEW-Tを作成中..."
                                >…</button>
                            ) : (
                                <button
                                    onClick={handleSkewtAdd}
                                    className="px-1.5 py-1 rounded bg-transparent hover:bg-slate-700/70 border border-slate-500/70 text-slate-300 hover:text-white text-[11px] font-black leading-none shadow-sm transition-colors"
                                    title={`${row.wp} の SKEW-T を作成`}
                                >+</button>
                            )
                        ) : null}
                    </div>

                    <div className="w-[42px] shrink-0 flex flex-col items-center justify-center leading-none py-0.5 font-mono">
                        <span className="text-[14px] text-cyan-300 font-bold">{row.gs || '-'}</span>
                        <span className="text-xs text-cyan-500/80 font-medium mt-0.5">{row.tas || '-'}</span>
                    </div>

                    <div className="w-[48px] shrink-0 flex flex-col items-center justify-center leading-none py-0.5 font-mono">
                        <span className="text-[13px] text-slate-300 font-bold">{formatTimePlus(row.ctme)}</span>
                        <span className="text-[11px] text-slate-500 font-medium mt-0.5">{formatTimePlus(row.rtme)}</span>
                    </div>
                    
                    <div className="w-[62px] shrink-0 flex flex-col px-0.5 gap-1 items-center">
                      <span className="text-blue-400 font-mono text-[15px] font-extrabold leading-none">{row.revisedEtoStr || "----"}</span>
                      <input 
                          type="text" 
                          readOnly
                          inputMode="none" 
                          lang="en"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          placeholder="ATO" 
                          value={row.ato} 
                          onChange={(e) => handleUpdateActual(row.wp, 'ato', e.target.value.replace(/[^0-9]/g, ''))} 
                          onFocus={() => openPad(row.wp, 'ato', 'ATO', row.ato, isTransferBlank)}
                          className={`w-full max-w-[65px] mx-auto bg-[#05070a] border rounded py-1 text-center font-mono text-[13px] font-bold focus:outline-none focus:ring-1 focus:ring-blue-500 transition-all ${row.ato ? 'border-blue-500/50 text-white' : 'border-slate-700 text-slate-400'}${padHighlight(row.wp, 'ato')}`} 
                      />
                    </div>
                    
                    <div className={`w-[24px] shrink-0 font-mono text-[11px] text-center font-bold ${parseInt(row.timeDiffStr) > 0 ? 'text-red-400' : parseInt(row.timeDiffStr) < 0 ? 'text-green-400' : 'text-slate-400'}`}>{row.timeDiffStr}</div>

                    <div className="w-[48px] shrink-0 font-mono text-[14px] text-slate-400 font-bold">{row.fob ? row.fob.toFixed(1) : ''}</div>

                    <div className="w-[56px] shrink-0 flex flex-col px-0.5 gap-1 items-center">
                      <input 
                          type="text" 
                          readOnly
                          inputMode="none" 
                          lang="en"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          placeholder="RMG" 
                          value={row.afob} 
                          onChange={(e) => handleUpdateActual(row.wp, 'afob', e.target.value.replace(/[^0-9.]/g, ''))} 
                          onFocus={() => openPad(row.wp, 'afob', 'FUEL', row.afob, isTransferBlank)}
                          className={`w-full bg-[#05070a] border rounded py-1 text-center font-mono text-[13px] font-bold focus:outline-none focus:ring-1 focus:ring-green-500 transition-all ${row.afob ? 'border-green-500/50 text-white' : 'border-slate-700 text-slate-400'}${padHighlight(row.wp, 'afob')}`} 
                      />
                      <span className={`font-mono text-[10px] leading-none ${row.fuelDiff > 0 ? 'text-green-400 font-bold' : row.fuelDiff < 0 ? 'text-red-400 font-bold' : 'text-transparent'}`}>
                          {row.fuelDiff !== null ? (`${row.fuelDiff > 0 ? '+' : ''}${row.fuelDiff.toFixed(1)}`) : '-'}
                      </span>
                    </div>

                    <div className={isTransferBlank ? "flex-1 flex justify-center px-1 min-w-[155px] max-w-[200px]" : "flex-1 flex justify-center gap-1 px-1 mt-2.5 min-w-[155px] max-w-[200px]"}>
                        {isTransferBlank ? (
                            <div className="flex items-center justify-center w-full h-[29px]">
                                {transferAlt ? (<span className="font-mono text-[15px] font-black text-red-400 whitespace-nowrap">{transferAlt}</span>) : null}
                            </div>
                        ) : (<>
                        <div className="flex flex-col items-center justify-center w-[45px] relative shrink-0">
                            <span className="absolute -top-3.5 text-[10px] text-slate-500 font-mono leading-none">{row.plnAlt || ""}</span>
                            <input 
                              type="text" 
                              readOnly
                              inputMode="none" 
                              lang="en"
                              autoCapitalize="characters" 
                              autoCorrect="off"
                              spellCheck={false}
                              placeholder="ALT" 
                              value={row.actAlt} 
                              onChange={(e) => handleUpdateActual(row.wp, 'actAlt', e.target.value.toUpperCase())} 
                              onFocus={() => openPad(row.wp, 'actAlt', 'ALT', row.actAlt, isTransferBlank)}
                              className={`w-full bg-[#05070a] border border-slate-700 rounded text-center text-[13px] font-mono font-bold py-1 text-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500 focus:outline-none transition-all shadow-inner px-0.5${padHighlight(row.wp, 'actAlt')}`} 
                            />
                        </div>
                        <div className="flex flex-col items-center justify-center w-[40px] relative shrink-0">
                            <span className="absolute -top-3.5 text-[10px] text-slate-500 font-mono leading-none">{row.plnTmp || ""}</span>
                            <input 
                              type="text" 
                              readOnly
                              inputMode="none" 
                              lang="en"
                              autoCapitalize="characters" 
                              autoCorrect="off"
                              spellCheck={false}
                              placeholder="TMP" 
                              value={row.actTmp} 
                              onChange={(e) => handleUpdateActual(row.wp, 'actTmp', e.target.value)} 
                              onFocus={() => openPad(row.wp, 'actTmp', 'TMP', row.actTmp, isTransferBlank)}
                              className={`w-full bg-[#05070a] border border-slate-700 rounded text-center text-[13px] font-mono font-bold py-1 text-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500 focus:outline-none transition-all shadow-inner px-0.5${padHighlight(row.wp, 'actTmp')}`} 
                            />
                        </div>
                        <div className="flex flex-col items-center justify-center flex-1 max-w-[65px] relative shrink-0">
                            <span className="absolute -top-3.5 text-[10px] text-slate-500 font-mono leading-none">{row.plnWind || ""}</span>
                            <input 
                              type="text" 
                              readOnly
                              inputMode="none" 
                              lang="en"
                              autoCapitalize="characters" 
                              autoCorrect="off"
                              spellCheck={false}
                              placeholder="WND" 
                              value={row.actWind} 
                              onChange={(e) => { const d = e.target.value.replace(/[^0-9]/g, '').slice(0, 6); handleUpdateActual(row.wp, 'actWind', d.length > 3 ? `${d.slice(0, 3)}/${d.slice(3)}` : d); }} 
                              onFocus={() => openPad(row.wp, 'actWind', 'WND', row.actWind, isTransferBlank)}
                              className={`w-full bg-[#05070a] border border-slate-700 rounded text-center text-[13px] font-mono font-bold py-1 text-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500 focus:outline-none transition-all shadow-inner px-0.5${padHighlight(row.wp, 'actWind')}`} 
                            />
                        </div>
                        </>)}
                    </div>

                    <div className="w-[60px] shrink-0 flex flex-col items-center justify-center leading-none">
                        <span className="text-[8px] text-purple-400 font-mono font-bold leading-none mb-0.5 whitespace-nowrap">
                              {row.isaDev !== undefined && !isNaN(row.isaDev) ? `ISA${row.isaDev >= 0 ? '+' : ''}${row.isaDev}` : ""}
                        </span>
                        <span className="font-mono text-[15px] font-black text-purple-400">{row.maxAlt}</span>
                        <span className="text-[10px] text-slate-500 font-mono mt-1">W:{row.currentWeight}</span>
                    </div>

                    <div className="w-[32px] shrink-0 flex justify-center items-center">
                        <button 
                            onClick={() => setMemoModal({ isOpen: true, wp: row.wp, text: row.memo })}
                            className={`p-1.5 rounded transition-colors border shadow-sm flex items-center justify-center ${row.memo ? 'bg-amber-600 border-amber-500 text-white' : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white hover:bg-slate-700'}`}
                            title={row.memo ? "Edit Memo" : "Add Memo"}
                        >
                            <span className="text-[13px] leading-none">📝</span>
                        </button>
                    </div>

                  </div>
                  </React.Fragment>
                )})}
              </div>

              {Array.isArray(skewtPages) && skewtPages.map((page, pi) => (
                page.kind === 'arrival' && skewtMatch.pageToRow[pi] === -1 ? (
                    <button key={`skstrip-arr-${pi}`} onClick={() => setSkewtViewerIndex(pi)}
                        className="w-full flex items-center justify-center gap-2 py-1.5 mt-1 rounded-lg bg-teal-900/40 hover:bg-teal-800/50 border border-teal-700/60 text-teal-200 text-[11px] font-bold transition-colors">
                        <SafeIcon name="CloudRain" className="w-3.5 h-3.5" /> 到着地 {page.name} SKEW-T
                    </button>
                ) : null
              ))}
            </div>
        </div>
      </div>
    </div>
  );
};