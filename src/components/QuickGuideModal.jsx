// QuickGuideModal.updated4.jsx — 2026-12-02 (updated3 の「PDFを保存」を Web Share 方式に変更 (本人報告: download 属性は iOS の PWA 内では無視されて PDF が開いてしまい戻れなかった): PDF を fetch して共有シート (navigator.share) を開き、「ファイルに保存」で保存できるようにした。画面遷移は起きない。共有が使えない環境では Blob URL のダウンロードにフォールバック。それ以外は updated3 のまま)
import React, { useState, useEffect } from 'react';
import { SafeIcon } from './SharedComponents';

export const QuickGuideModal = ({ isOpen, onClose }) => {
  const [hideSetup, setHideSetup] = useState(false);
  const [showManual, setShowManual] = useState(false); // 取扱説明書ビューア (2026-12-02)
  const [manualZoom, setManualZoom] = useState(false);

  useEffect(() => {
    if (isOpen) {
      const stored = localStorage.getItem('hideSetupGuide');
      setHideSetup(stored === 'true');
      setShowManual(false);
      setManualZoom(false);
    }
  }, [isOpen]);

  const handleCheckboxChange = (e) => {
    const checked = e.target.checked;
    setHideSetup(checked);
    if (checked) {
      localStorage.setItem('hideSetupGuide', 'true');
    } else {
      localStorage.removeItem('hideSetupGuide');
    }
  };

  if (!isOpen) return null;

  const handleSavePdf = async () => {
    try {
      const res = await fetch('/7pt-manual.pdf');
      if (!res.ok) return;
      const blob = await res.blob();
      const file = new File([blob], '7pt-manual.pdf', { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file] });
        return;
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = '7pt-manual.pdf';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (e) { /* 共有シートのキャンセル等は無視 */ }
  };

  return (
    <>
    <div className="fixed inset-0 z-[500] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 animate-in fade-in" onClick={onClose}>
      <div className="bg-slate-800 border border-slate-600 rounded-2xl shadow-2xl p-6 flex flex-col gap-4 max-w-2xl w-full max-h-[85vh]" onClick={e => e.stopPropagation()}>
        
        <div className="flex items-center gap-2 text-rose-400 border-b border-slate-700 pb-2 shrink-0">
          <SafeIcon name="HelpCircle" className="w-6 h-6" />
          <h2 className="text-lg font-black text-white">7PT クイックガイド</h2>
        </div>

        <button type="button" onClick={() => setShowManual(true)}
          className="shrink-0 flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white font-black py-2.5 rounded-xl transition-colors shadow">
          <SafeIcon name="BookOpen" className="w-5 h-5" />
          取扱説明書を開く
        </button>

        <div className="overflow-y-auto custom-scrollbar pr-2 space-y-6 text-sm text-slate-300">

          {!hideSetup && (
            <div className="bg-[#0b2447] border border-blue-500/50 rounded-xl p-4 shadow-inner relative overflow-hidden">
              <div className="absolute top-[-20px] right-[-20px] opacity-10">
                <SafeIcon name="Smartphone" className="w-40 h-40" />
              </div>
              
              <div className="flex items-center gap-2 text-blue-400 font-black text-sm md:text-base mb-2 relative z-10">
                <SafeIcon name="AlertCircle" className="w-5 h-5" />
                <span>【重要】初回セットアップのお願い</span>
              </div>
              
              <p className="text-xs md:text-sm text-blue-100 leading-relaxed font-medium relative z-10 mb-3">
                本アプリは<span className="text-amber-400 font-bold mx-1">「ホーム画面に追加」</span>してご利用いただくよう設計されています。<br className="hidden md:block"/>
                ブラウザの検索バーなどを消し、全画面で快適に操作するために、<br className="hidden md:block"/>
                以下の手順でホーム画面に追加してからお使いください。
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 relative z-10 mb-3">
                <div className="bg-[#121c2f] border border-blue-900/50 rounded-lg p-2.5 flex items-center gap-3">
                  <div className="text-blue-400 shrink-0"><SafeIcon name="Share" className="w-6 h-6" /></div>
                  <div className="flex flex-col">
                    <span className="text-[10px] text-blue-400 font-black tracking-wider">STEP 1</span>
                    <span className="text-xs text-white font-bold leading-tight mt-0.5">ブラウザの<br/>「共有マーク」をタップ</span>
                  </div>
                </div>
                
                <div className="bg-[#121c2f] border border-blue-900/50 rounded-lg p-2.5 flex items-center gap-3">
                  <div className="text-sky-400 shrink-0"><SafeIcon name="PlusSquare" className="w-6 h-6" /></div>
                  <div className="flex flex-col">
                    <span className="text-[10px] text-sky-400 font-black tracking-wider">STEP 2</span>
                    <span className="text-xs text-white font-bold leading-tight mt-0.5">メニューから<br/>「ホーム画面に追加」</span>
                  </div>
                </div>

                <div className="bg-[#062c21] border border-emerald-900/50 rounded-lg p-2.5 flex items-center gap-3">
                  <div className="text-emerald-400 shrink-0"><SafeIcon name="Smartphone" className="w-6 h-6" /></div>
                  <div className="flex flex-col">
                    <span className="text-[10px] text-emerald-400 font-black tracking-wider">STEP 3</span>
                    <span className="text-xs text-white font-bold leading-tight mt-0.5">追加されたアイコンから<br/>アプリを起動！</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 mt-2 relative z-10 border-t border-blue-800/50 pt-2">
                <input 
                  type="checkbox" 
                  id="hideSetupCheckbox" 
                  checked={hideSetup}
                  onChange={handleCheckboxChange}
                  className="w-4 h-4 rounded bg-slate-900 border-slate-600 text-emerald-500 focus:ring-emerald-500 focus:ring-offset-slate-900"
                />
                <label htmlFor="hideSetupCheckbox" className="text-xs text-blue-200 cursor-pointer select-none">
                  今後このセットアップ案内を表示しない
                </label>
              </div>
            </div>
          )}
          
          <section>
            <h3 className="text-emerald-400 font-bold mb-2 border-l-4 border-emerald-400 pl-2">1. データの読み込み (LOAD)</h3>
            <p className="text-xs leading-relaxed ml-1">
              ヘッダーの <span className="bg-emerald-600 text-white px-1.5 py-0.5 rounded font-bold">LOAD</span> ボタンから、PDF（Information Package）を選択するか、テキストをペーストすることで、機番・便名・重量・温度・経路などを読み込んで各計算に自動反映されます。
            </p>
          </section>

          <section>
            <h3 className="text-sky-400 font-bold mb-2 border-l-4 border-sky-400 pl-2">2. ヘッダーボタンの機能</h3>
            <ul className="text-xs leading-relaxed space-y-2 pl-1">
              <li><span className="bg-sky-600 px-1.5 py-0.5 rounded text-white font-mono font-bold">PANA</span> / <span className="bg-indigo-600 px-1.5 py-0.5 rounded text-white font-mono font-bold">INMA</span> / <span className="bg-emerald-600 px-1.5 py-0.5 rounded text-white font-mono font-bold">DOM</span> : 機内Wi-Fiポータルへ接続します。（PANAを長押しでパスワード登録。パスワードの入力時にペースト可能。）</li>
              <li><span className="bg-blue-500 px-1.5 py-0.5 rounded text-white font-mono font-bold">SKEW-T</span> : 経路上のPointのETOにおける一番近い時間のSkewTをPDFで作成。DEP/ARRのみホドグラフを作成。遅延時も対応可能。</li>
              <li><span className="bg-purple-600 px-1.5 py-0.5 rounded text-white font-mono font-bold">DRM</span> : 欧州線でのDRM送信のため抽出した便名を件名に入れた状態でGmailを起動します。</li>
              <li><span className="bg-orange-600 px-1.5 py-0.5 rounded text-white font-mono font-bold">BDYC</span> : 当該機番のBuddycomを起動します。</li>
              <li><span className="bg-yellow-600 px-1.5 py-0.5 rounded text-white font-mono font-bold">FR24</span> : FlightRadar24が起動し、便名にペーストできます。</li>
              <li><span className="bg-pink-600 px-1.5 py-0.5 rounded text-white font-mono font-bold">ALC</span> : リモートアルコール検査</li>
              <li><span className="bg-sky-600 px-1.5 py-0.5 rounded text-white font-mono font-bold">CKIN</span> : オンラインチェックイン</li>
              <li><span className="bg-emerald-600 px-1.5 py-0.5 rounded text-white font-mono font-bold">UPDT</span> : アプリ更新</li>
              <li><span className="bg-blue-900/60 border border-blue-500/50 px-1.5 py-0.5 rounded text-blue-200 font-mono font-bold">SHARE</span> : アプリのQRを表示</li>
            </ul>
          </section>

          <section>
            <h3 className="text-amber-400 font-bold mb-3 border-l-4 border-amber-400 pl-2">3. ダッシュボード (DASHBOARD)</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pl-1 text-xs">
              
              <div className="bg-slate-900/50 p-2.5 rounded border border-slate-700 md:col-span-2">
                <div className="text-amber-300 font-bold mb-1">DASHBOARD</div>
                <p className="leading-relaxed">
                  PTOW/PLDWを読み込んでVREF、Flap Up Maneuver、Hold Speedや、着陸時のMAX AUTO / MAN 距離などをスライダーと連動してリアルタイムに計算します。<br/>
                  <span className="text-rose-400 mt-1 inline-block font-bold">ENG INOPを選ぶとPTOWを着陸重量に反映するのでTAKEOFF RTNが可能かの判断に使用できます。</span>
                </p>
              </div>

              <div className="bg-slate-900/50 p-2.5 rounded border border-slate-700">
                <div className="text-amber-300 font-bold mb-1">TFC INFO</div>
                <ul className="leading-relaxed list-disc pl-4 space-y-1">
                  <li>読み込んだ便の前後の便を表示</li>
                  <li>便名を入力することで関連機の情報を表示</li>
                </ul>
              </div>

              <div className="bg-slate-900/50 p-2.5 rounded border border-slate-700">
                <div className="text-amber-300 font-bold mb-1">WX/MNM</div>
                <p className="leading-relaxed">WX悪化時のフローやFPL記号の説明</p>
              </div>
              
              <div className="bg-slate-900/50 p-2.5 rounded border border-slate-700">
                <div className="text-amber-300 font-bold mb-1">RDR</div>
                <p className="leading-relaxed">各種雲画像を表示。<br/>DEV幅を表示可能。</p>
              </div>

              <div className="bg-slate-900/50 p-2.5 rounded border border-slate-700">
                <div className="text-amber-300 font-bold mb-1">ETOPS</div>
                <ul className="leading-relaxed list-disc pl-4 space-y-1">
                  <li>欧州線のみADDITIONAL FUEL要否の判断ツール</li>
                  <li>HF周波数の取得</li>
                  <li>ETOPS関連情報</li>
                </ul>
              </div>
              
              <div className="bg-slate-900/50 p-3 rounded border border-slate-700 md:col-span-2">
                <div className="text-amber-300 font-bold mb-2">NAVLOG</div>
                <ul className="leading-relaxed list-disc pl-4 space-y-1">
                  <li>DIST CK機能あり</li>
                  <li>同じLOGをLOADしている状況でSYNCボタンで記録したものの引き継ぎ機能</li>
                  <li>STDからAVG TAXI OUT/ INでETAを表示し、そのETAに基づき目的地の天気と予想気温を表示</li>
                  <li>NOWボタンを押すと次のWPTに移動</li>
                  <li>ET/LTは実飛行時間に合わせて変化</li>
                  <li>ETOはATOを入力することで変化するがTIME DIFFはTAKEOFF TIMEからの誤差を表示する</li>
                  <li>TIME DIFFとFUEL DIFFを上部ヘッダーに固定してグラフ表示</li>
                  <li>最寄りのETOPS ALTNをハイライト表示</li>
                  <li><span className="text-sky-300 font-bold">POINTを長押しすると通過時に教えてくれる(SLEEP時や他のアプリを使用する場合はタイマー推奨)</span></li>
                  <li><span className="text-amber-300 font-bold">最寄りふたつのADEQ APOを距離と合わせて表示。APOを触ると空港名を表示。</span></li>
                </ul>
              </div>
              
              <div className="bg-slate-900/50 p-2.5 rounded border border-slate-700 md:col-span-2">
                <div className="text-amber-300 font-bold mb-1">DOCS</div>
                <p className="leading-relaxed">危険品の混載確認や、配慮を要する旅客情報の確認、Tarmac Delay時の対応タイムラインおよびチェックリストの利用ができます。</p>
              </div>

              <div className="bg-slate-900/50 p-2.5 rounded border border-slate-700">
                <div className="text-amber-300 font-bold mb-1">スマカタ</div>
                <p className="leading-relaxed">よく使うものの直リンク</p>
              </div>

              <div className="bg-slate-900/50 p-2.5 rounded border border-slate-700">
                <div className="text-amber-300 font-bold mb-1">REST CALC</div>
                <ul className="leading-relaxed list-disc pl-4 space-y-1">
                  <li>REST計算ツール</li>
                  <li>T/O TIMEはSTD+AVG TAXI TIMEがDEFAULT</li>
                </ul>
              </div>

              <div className="bg-slate-900/50 p-2.5 rounded border border-slate-700 md:col-span-2">
                <div className="text-amber-300 font-bold mb-1">APP CALC</div>
                <ul className="leading-relaxed list-disc pl-4 space-y-1">
                  <li>温度変化によるLDA時のFAFからMXまでのFPA計算</li>
                  <li>ILSZ34Lでは高温時にFAF手前のどれくらいでGS CAPTUREするかを算出</li>
                  <li>TRAFFIC PATTERNとMIN CIRCでは降下開始点を算出</li>
                </ul>
              </div>
              
              <div className="bg-slate-900/50 p-2.5 rounded border border-slate-700">
                <div className="text-amber-300 font-bold mb-1">TARMAC</div>
                <p className="leading-relaxed">各国のルールを適用したフローチャートを表示</p>
              </div>

              <div className="bg-slate-900/50 p-2.5 rounded border border-slate-700">
                <div className="text-amber-300 font-bold mb-1">XWIND</div>
                <p className="leading-relaxed">TAIL LIMITを選択可能</p>
              </div>

              <div className="bg-slate-900/50 p-2.5 rounded border border-slate-700">
                <div className="text-amber-300 font-bold mb-1">SID</div>
                <p className="leading-relaxed">WELDA/TAURA/ROVERの通過高度</p>
              </div>

              <div className="bg-slate-900/50 p-2.5 rounded border border-slate-700 md:col-span-2">
                <div className="text-amber-300 font-bold mb-1">TO LIMIT</div>
                <p className="leading-relaxed">FRMを考慮しB/Oを入力することによりTAKEOFF LIMIT時間の3分前とLIMIT時間をカレンダーに登録して通知を受け取る</p>
              </div>

            </div>
          </section>

        </div>

        <button onClick={onClose} className="shrink-0 w-full mt-2 bg-slate-700 hover:bg-slate-600 text-white font-bold py-3 rounded-xl transition-colors shadow-lg">
          閉じる
        </button>
      </div>
    </div>

    {showManual && (
      <div className="fixed inset-0 z-[600] bg-slate-950 flex flex-col">
        <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-2.5 bg-slate-900 border-b border-slate-700" style={{ paddingTop: 'max(0.625rem, env(safe-area-inset-top))' }}>
          <span className="text-white font-black text-sm sm:text-base pl-1">7PT 取扱説明書</span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setManualZoom(!manualZoom)}
              className="px-3 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-black">
              {manualZoom ? '標準' : '拡大'}
            </button>
            <button type="button" onClick={handleSavePdf}
              className="px-3 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-black">
              PDFを保存
            </button>
            <button type="button" onClick={() => setShowManual(false)} aria-label="説明書を閉じる"
              className="flex items-center gap-1 px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-black">
              <SafeIcon name="X" className="w-4 h-4" />
              閉じる
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-auto bg-slate-800">
          <div className={manualZoom ? 'w-[190%]' : 'w-full max-w-3xl mx-auto'}>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
              <img key={n} src={`/manual/page-${n}.png`} alt={`取扱説明書 ${n}ページ`}
                className="w-full block mb-2 bg-white" draggable={false} />
            ))}
          </div>
        </div>
      </div>
    )}
    </>
  );
};