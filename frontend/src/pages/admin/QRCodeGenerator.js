import React, { useEffect, useState } from 'react';
import QRCode from 'react-qr-code';
import api from '../../utils/api';
import { notifySuccess, notifyError } from '../../utils/notify';
import { Printer, X } from 'lucide-react';

const QR_TEMPLATE = `${process.env.PUBLIC_URL || ''}/images/table-qr-template.png`;

const QRCodeGenerator = () => {
  const [startNum, setStartNum] = useState('1');
  const [endNum, setEndNum] = useState('10');
  const [baseUrl, setBaseUrl] = useState(() => localStorage.getItem('qr_base_url') || '');
  const [detectedIp, setDetectedIp] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [printStartNum, setPrintStartNum] = useState('1');
  const [printEndNum, setPrintEndNum] = useState('10');
  const [printTables, setPrintTables] = useState([]);
  const [isPrintPending, setIsPrintPending] = useState(false);

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const [settingsRes, infoRes] = await Promise.allSettled([
          api.get('/settings'),
          api.get('/server-info')
        ]);

        let serverIp = '';
        if (infoRes.status === 'fulfilled' && infoRes.value.data?.primaryIp) {
          serverIp = infoRes.value.data.primaryIp;
          setDetectedIp(serverIp);
        }

        const localSaved = localStorage.getItem('qr_base_url');
        const dbSaved = settingsRes.status === 'fulfilled'
          ? settingsRes.value.data?.table_qr_base_url
          : null;

        if (dbSaved) {
          setBaseUrl(dbSaved);
          localStorage.setItem('qr_base_url', dbSaved);
        } else if (localSaved) {
          setBaseUrl(localSaved);
        } else if (serverIp && serverIp !== 'localhost') {
          const detectedUrl = `http://${serverIp}:3000`;
          setBaseUrl(detectedUrl);
          localStorage.setItem('qr_base_url', detectedUrl);
        }
      } catch (error) {
        console.error('Error fetching QR configuration:', error);
      }
    };

    fetchConfig();
  }, []);

  const handleBaseUrlChange = (value) => {
    setBaseUrl(value);
    localStorage.setItem('qr_base_url', value);
  };

  const saveToDatabase = async (urlToSave = baseUrl) => {
    if (!urlToSave.trim()) {
      notifyError('Base URL tidak boleh kosong!');
      return;
    }

    setIsSaving(true);
    try {
      localStorage.setItem('qr_base_url', urlToSave);
      await api.put('/settings', { table_qr_base_url: urlToSave });
      notifySuccess('Base URL berhasil disimpan!');
    } catch (error) {
      notifyError(`Gagal menyimpan: ${error.response?.data?.error || error.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleUseDetectedIp = () => {
    if (!detectedIp) return;
    const detectedUrl = `http://${detectedIp}:3000`;
    handleBaseUrlChange(detectedUrl);
    saveToDatabase(detectedUrl);
  };

  const parseRange = (fromValue, toValue) => {
    const from = Number(fromValue);
    const to = Number(toValue);
    return {
      from,
      to,
      valid: String(fromValue).trim() !== '' && String(toValue).trim() !== '' &&
        Number.isInteger(from) && Number.isInteger(to) && from >= 1 && to >= from
    };
  };

  const currentRange = parseRange(startNum, endNum);
  const tables = currentRange.valid
    ? Array.from({ length: currentRange.to - currentRange.from + 1 }, (_, index) => currentRange.from + index)
    : [];

  const printRange = parseRange(printStartNum, printEndNum);
  const selectedPrintTables = printRange.valid
    ? Array.from({ length: printRange.to - printRange.from + 1 }, (_, index) => printRange.from + index)
    : [];
  const printSheets = [];
  for (let index = 0; index < printTables.length; index += 2) {
    printSheets.push(printTables.slice(index, index + 2));
  }

  const handlePrint = () => {
    const range = parseRange(startNum, endNum);
    if (!range.valid) {
      notifyError('Rentang meja tidak valid. Nomor meja minimal 1 dan nomor akhir harus sama dengan atau lebih besar dari nomor awal.');
      return;
    }

    setPrintStartNum(String(range.from));
    setPrintEndNum(String(range.to));
    setShowPrintModal(true);
  };

  const handleConfirmPrint = () => {
    if (!printRange.valid) {
      notifyError('Rentang nomor meja tidak valid!');
      return;
    }
    if (!baseUrl.trim()) {
      notifyError('Base URL tidak boleh kosong!');
      return;
    }

    setPrintTables(selectedPrintTables);
    setShowPrintModal(false);
    setIsPrintPending(true);
  };

  useEffect(() => {
    if (!isPrintPending) return undefined;

    const handleAfterPrint = () => {
      setIsPrintPending(false);
      setPrintTables([]);
    };

    window.addEventListener('afterprint', handleAfterPrint);
    const printTimer = window.setTimeout(() => window.print(), 350);
    return () => {
      window.clearTimeout(printTimer);
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, [isPrintPending]);

  useEffect(() => {
    if (!showPrintModal) return undefined;
    const handleEscape = (event) => {
      if (event.key === 'Escape') setShowPrintModal(false);
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [showPrintModal]);

  const renderPoster = (tableNumber) => {
    const cleanBaseUrl = baseUrl.replace(/\/+$/, '');
    const qrValue = `${cleanBaseUrl}/customer/menu?table=${tableNumber}`;
    const displayNumber = String(tableNumber).padStart(2, '0');

    return (
      <article className="qr-poster" key={tableNumber} aria-label={`QR Code meja ${displayNumber}`}>
        <img className="qr-template-image" src={QR_TEMPLATE} alt="Template QR meja Billion Coffee" />
        <div className="qr-template-table-number">{displayNumber}</div>
        <div className="qr-template-code" aria-label={`QR untuk meja ${tableNumber}`}>
          <QRCode
            value={qrValue}
            size={512}
            bgColor="#ffffff"
            fgColor="#000000"
            level="M"
            style={{ width: '100%', height: '100%', display: 'block' }}
          />
        </div>
      </article>
    );
  };

  return (
    <div className="qr-page">

      <section className="qr-config-card d-print-none">

        <div className="qr-info-box">
          <div>
            <strong>Perhatikan Base URL.</strong> Gunakan IP Address komputer, bukan localhost, agar QR dapat dibuka dari HP pelanggan yang terhubung ke Wi-Fi yang sama.
          </div>
          {detectedIp && (
            <button type="button" className="detected-ip-button" onClick={handleUseDetectedIp}>
              Gunakan IP terdeteksi: {detectedIp}
            </button>
          )}
        </div>

        <div className="qr-config-row">
          <div className="config-field base-url-field">
            <label htmlFor="qr-base-url">Base URL (Frontend)</label>
            <input
              id="qr-base-url"
              type="text"
              placeholder="http://192.168.10.97:3000"
              value={baseUrl}
              onChange={(event) => handleBaseUrlChange(event.target.value)}
            />
          </div>

          <div className="config-field number-field">
            <label htmlFor="qr-start-number">Nomor meja awal</label>
            <input
              id="qr-start-number"
              type="number"
              min="1"
              step="1"
              value={startNum}
              onFocus={(event) => event.target.select()}
              onChange={(event) => setStartNum(event.target.value)}
            />
          </div>

          <div className="config-field number-field">
            <label htmlFor="qr-end-number">Nomor meja akhir</label>
            <input
              id="qr-end-number"
              type="number"
              min="1"
              step="1"
              value={endNum}
              onFocus={(event) => event.target.select()}
              onChange={(event) => setEndNum(event.target.value)}
            />
          </div>

          <div className="qr-config-actions">
            <button type="button" className="save-btn" onClick={() => saveToDatabase(baseUrl)} disabled={isSaving}>
              {isSaving ? 'Menyimpan...' : 'Simpan URL'}
            </button>
            <button type="button" className="print-btn" onClick={handlePrint}>
              <Printer size={16} />
              Cetak QR
            </button>
          </div>
        </div>
        {!currentRange.valid && (
          <p className="qr-validation-message">Masukkan nomor meja berupa bilangan bulat minimal 1. Nomor akhir tidak boleh lebih kecil dari nomor awal.</p>
        )}
      </section>

      <div className="qr-preview-heading d-print-none">
        <div>
          <h4>Preview Kartu Meja</h4>
          <p>Nomor ditampilkan dua digit, sedangkan isi QR menyesuaikan nomor meja sebenarnya.</p>
        </div>
        <span>{tables.length} kartu</span>
      </div>

      <section id="printable-area" className="qr-grid d-print-none">
        {tables.length > 0 ? tables.map(renderPoster) : (
          <div className="qr-empty-state">Belum ada preview. Periksa kembali rentang nomor meja.</div>
        )}
      </section>

      <div id="qr-selected-print-area" className="qr-print-only">
        {printSheets.map((sheet, index) => (
          <div key={index} className={`qr-print-sheet ${sheet.length === 1 ? 'single' : ''}`}>
            {sheet.map(renderPoster)}
          </div>
        ))}
      </div>

      {showPrintModal && (
        <div
          className="qr-print-modal-overlay d-print-none"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowPrintModal(false);
          }}
        >
          <div className="qr-print-modal" role="dialog" aria-modal="true" aria-labelledby="qrPrintModalTitle">
            <div className="qr-print-modal-header">
              <div className="qr-print-modal-heading">
                <div className="qr-print-modal-icon"><Printer size={19} /></div>
                <div>
                  <h4 id="qrPrintModalTitle">Cetak QR Code Meja</h4>
                  <p>Pilih rentang nomor meja yang ingin dicetak.</p>
                </div>
              </div>
              <button type="button" className="qr-print-modal-close" onClick={() => setShowPrintModal(false)} aria-label="Tutup popup">
                <X size={19} />
              </button>
            </div>

            <div className="qr-print-modal-body">
              <div className="qr-print-modal-fields">
                <div className="qr-print-modal-field">
                  <label htmlFor="qr-print-start">Dari meja</label>
                  <input
                    id="qr-print-start"
                    type="number"
                    min="1"
                    step="1"
                    value={printStartNum}
                    onChange={(event) => setPrintStartNum(event.target.value)}
                    onFocus={(event) => event.target.select()}
                    autoFocus
                  />
                </div>
                <span className="qr-print-modal-separator">sampai</span>
                <div className="qr-print-modal-field">
                  <label htmlFor="qr-print-end">Sampai meja</label>
                  <input
                    id="qr-print-end"
                    type="number"
                    min="1"
                    step="1"
                    value={printEndNum}
                    onChange={(event) => setPrintEndNum(event.target.value)}
                    onFocus={(event) => event.target.select()}
                  />
                </div>
              </div>

              {!printRange.valid && (
                <p className="qr-print-modal-error">Nomor meja harus bilangan bulat minimal 1 dan nomor akhir tidak boleh lebih kecil dari nomor awal.</p>
              )}

              <div className="qr-print-modal-summary">
                <div><span>Total QR dipilih</span><strong>{selectedPrintTables.length} Meja</strong></div>
                <div><span>Estimasi lembar A4</span><strong>{Math.ceil(selectedPrintTables.length / 2)} Halaman</strong></div>
              </div>
              <p className="qr-print-modal-note">Maksimal 2 kartu dalam satu lembar A4 landscape. Hanya nomor meja yang dipilih yang akan dicetak.</p>
            </div>

            <div className="qr-print-modal-actions">
              <button type="button" className="qr-print-cancel" onClick={() => setShowPrintModal(false)}>Batal</button>
              <button type="button" className="qr-print-confirm" onClick={handleConfirmPrint} disabled={!printRange.valid || !baseUrl.trim()}>
                <Printer size={15} /> Cetak QR Codes
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .qr-page {
          min-height: 100vh;
          padding: 30px 34px 64px;
          background: #101114;
          color: #f5f5f5;
        }
        .qr-page-header, .qr-config-heading, .qr-preview-heading {
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          gap: 20px;
        }
        .qr-page-header { margin: 0 auto 24px; max-width: 1500px; }
        .qr-eyebrow { margin: 0 0 7px; color: #9b9da5; font-size: 10px; font-weight: 800; letter-spacing: 2px; }
        .qr-page-heading { margin: 0; color: #fff; font-size: 27px; font-weight: 800; letter-spacing: -.6px; }
        .qr-page-description { margin: 7px 0 0; color: #9da0a8; font-size: 13px; }
        .qr-page-count { display: flex; flex-direction: column; align-items: flex-end; gap: 3px; color: #90939b; font-size: 11px; }
        .qr-page-count strong { color: #fff; font-size: 18px; }
        .qr-config-card {
          max-width: 1500px;
          margin: 0 auto 32px;
          padding: 22px 24px 24px;
          border: 1px solid #303238;
          border-radius: 16px;
          background: linear-gradient(145deg, #1b1c20, #151619);
          box-shadow: 0 14px 40px rgba(0,0,0,.18);
        }
        .qr-config-heading { align-items: center; margin-bottom: 17px; }
        .qr-config-heading h4, .qr-preview-heading h4 { margin: 0; color: #f7f7f7; font-size: 16px; font-weight: 800; }
        .qr-config-heading p, .qr-preview-heading p { margin: 5px 0 0; color: #92949c; font-size: 12px; }
        .qr-config-status { padding: 6px 10px; border: 1px solid #55585e; border-radius: 999px; color: #e4e4e4; font-size: 9px; font-weight: 800; letter-spacing: 1.2px; }
        .qr-info-box {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          padding: 12px 15px;
          margin-bottom: 18px;
          border: 1px solid #383a40;
          border-radius: 10px;
          background: #202126;
          color: #b6b7bd;
          font-size: 12px;
          line-height: 1.55;
        }
        .qr-info-box strong { color: #fff; }
        .detected-ip-button { flex-shrink: 0; padding: 8px 11px; border: 1px solid #777a82; border-radius: 8px; background: #303137; color: #fff; font-size: 11px; font-weight: 700; cursor: pointer; }
        .detected-ip-button:hover { background: #41434a; }
        .qr-config-row { display: flex; align-items: flex-end; flex-wrap: wrap; gap: 14px; }
        .config-field { display: flex; flex-direction: column; gap: 7px; min-width: 0; }
        .config-field label, .qr-print-modal-field label { color: #d6d7db; font-size: 11px; font-weight: 700; }
        .config-field input, .qr-print-modal-field input {
          width: 100%; min-width: 0; height: 42px; padding: 0 12px;
          border: 1px solid #404249; border-radius: 8px; outline: none;
          background: #101114; color: #f5f5f5; font-size: 13px;
        }
        .config-field input:focus, .qr-print-modal-field input:focus { border-color: #bfc0c5; box-shadow: 0 0 0 3px rgba(255,255,255,.07); }
        .base-url-field { flex: 2 1 360px; }
        .number-field { flex: 0 1 155px; }
        .qr-config-actions { display: flex; gap: 9px; margin-left: auto; }
        .qr-config-actions button, .qr-print-confirm, .qr-print-cancel {
          display: inline-flex; align-items: center; justify-content: center; gap: 8px;
          min-height: 42px; padding: 0 16px; border-radius: 8px;
          font-size: 12px; font-weight: 800; cursor: pointer; transition: .18s ease;
        }
        .save-btn { border: 1px solid #60636b; background: #292b30; color: #f5f5f5; }
        .save-btn:hover:not(:disabled) { background: #3a3c43; }
        .print-btn { border: 1px solid #f0f0f0; background: #f4f4f4; color: #111; }
        .print-btn:hover { background: #dcdcdc; }
        .qr-config-actions button:disabled, .qr-print-confirm:disabled { opacity: .5; cursor: not-allowed; }
        .qr-validation-message { margin: 14px 0 0; color: #f0b5b5; font-size: 12px; }
        .qr-preview-heading { max-width: 1500px; margin: 0 auto 16px; align-items: flex-end; }
        .qr-preview-heading > span { color: #a5a6ad; font-size: 11px; font-weight: 700; }
        .qr-grid {
          max-width: 1500px; margin: 0 auto;
          display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 270px), 350px));
          justify-content: center; align-items: start; gap: 25px;
        }
        .qr-poster { position: relative; container-type: inline-size; width: 100%; max-width: 350px; margin: 0 auto; overflow: hidden; line-height: 0; }
        .qr-template-image { display: block; width: 100%; height: auto; user-select: none; -webkit-user-drag: none; }
        .qr-template-table-number {
          position: absolute; top: 14.8%; left: 30%; width: 40%; height: 11.5%;
          display: flex; align-items: center; justify-content: center;
          color: #fff; font-family: Arial, Helvetica, sans-serif;
          font-size: clamp(30px, 16.5cqw, 80px); font-weight: 900; font-style: italic;
          line-height: 1; letter-spacing: -3px; text-align: center;
          text-shadow: 0 2px 3px rgba(0,0,0,.35); white-space: nowrap;
        }
        .qr-template-code {
          position: absolute; top: 30.1%; left: 32.5%; width: 35%; aspect-ratio: 1 / 1;
          box-sizing: border-box; padding: 4.8%; overflow: hidden;
          border-radius: 10%; background: #fff;
          box-shadow: 0 0 0 1px rgba(255,255,255,.2);
        }
        .qr-empty-state { grid-column: 1 / -1; padding: 42px 20px; border: 1px dashed #484a51; border-radius: 12px; color: #a5a6ad; text-align: center; font-size: 13px; }
        .qr-print-only { display: none; }
        .qr-print-modal-overlay {
          position: fixed; inset: 0; z-index: 9999; display: flex; align-items: center; justify-content: center;
          padding: 20px; background: rgba(0,0,0,.72); backdrop-filter: blur(5px);
        }
        .qr-print-modal { width: min(100%, 470px); overflow: hidden; border: 1px solid #3a3c42; border-radius: 16px; background: #1b1c20; box-shadow: 0 24px 80px rgba(0,0,0,.55); }
        .qr-print-modal-header { display: flex; justify-content: space-between; align-items: center; padding: 19px 20px; border-bottom: 1px solid #303137; }
        .qr-print-modal-heading { display: flex; align-items: center; gap: 12px; }
        .qr-print-modal-icon { width: 39px; height: 39px; display: grid; place-items: center; border: 1px solid #4a4c52; border-radius: 10px; color: #fff; }
        .qr-print-modal-heading h4 { margin: 0; color: #fff; font-size: 15px; font-weight: 800; }
        .qr-print-modal-heading p { margin: 4px 0 0; color: #999ba3; font-size: 11px; }
        .qr-print-modal-close { width: 34px; height: 34px; display: grid; place-items: center; border: 0; border-radius: 8px; background: transparent; color: #bfc0c5; cursor: pointer; }
        .qr-print-modal-close:hover { background: #303137; color: #fff; }
        .qr-print-modal-body { padding: 21px 20px 18px; }
        .qr-print-modal-fields { display: flex; align-items: flex-end; gap: 12px; }
        .qr-print-modal-field { flex: 1; display: flex; flex-direction: column; gap: 7px; }
        .qr-print-modal-separator { padding-bottom: 13px; color: #858790; font-size: 11px; }
        .qr-print-modal-error { margin: 12px 0 0; color: #f0aaaa; font-size: 11px; line-height: 1.5; }
        .qr-print-modal-summary { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 18px; }
        .qr-print-modal-summary > div { display: flex; flex-direction: column; gap: 6px; padding: 13px; border: 1px solid #34363d; border-radius: 9px; background: #222329; }
        .qr-print-modal-summary span { color: #999ba3; font-size: 10px; }
        .qr-print-modal-summary strong { color: #fff; font-size: 17px; }
        .qr-print-modal-note { margin: 14px 0 0; color: #999ba3; font-size: 10px; line-height: 1.55; }
        .qr-print-modal-actions { display: flex; justify-content: flex-end; gap: 9px; padding: 15px 20px; border-top: 1px solid #303137; }
        .qr-print-cancel { border: 1px solid #484a51; background: #27282d; color: #e8e8ea; }
        .qr-print-cancel:hover { background: #383a40; }
        .qr-print-confirm { border: 1px solid #f4f4f4; background: #f4f4f4; color: #111; }
        .qr-print-confirm:hover:not(:disabled) { background: #ddd; }

        @media (max-width: 760px) {
          .qr-page { padding: 23px 15px 45px; }
          .qr-page-header { align-items: flex-start; }
          .qr-page-count { padding-top: 7px; }
          .qr-config-card { padding: 18px 15px; }
          .qr-info-box { flex-direction: column; align-items: flex-start; }
          .detected-ip-button { max-width: 100%; }
          .base-url-field { flex-basis: 100%; }
          .number-field { flex: 1 1 calc(50% - 7px); }
          .qr-config-actions { width: 100%; margin-left: 0; }
          .qr-config-actions button { flex: 1; }
          .qr-grid { grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 330px)); gap: 18px; }
        }
        @media (max-width: 480px) {
          .qr-page-header { flex-direction: column; align-items: flex-start; gap: 12px; }
          .qr-page-count { align-items: flex-start; }
          .qr-config-heading { align-items: flex-start; }
          .qr-print-modal-fields { align-items: stretch; flex-direction: column; }
          .qr-print-modal-separator { display: none; }
          .qr-print-modal-actions button { flex: 1; }
        }

        @media print {
          @page { size: A4 landscape; margin: 8mm; }
          html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          body * { visibility: hidden !important; }
          #qr-selected-print-area, #qr-selected-print-area * { visibility: visible !important; }
          #qr-selected-print-area { display: block !important; position: absolute !important; top: 0 !important; left: 0 !important; width: 281mm !important; margin: 0 !important; padding: 0 !important; background: #fff !important; }
          .qr-print-sheet {
            width: 281mm !important; height: 194mm !important; margin: 0 !important; padding: 0 !important;
            display: grid !important; grid-template-columns: repeat(2, 112mm) !important;
            align-items: center !important; justify-content: center !important; justify-items: center !important;
            gap: 8mm !important; overflow: hidden !important; background: #fff !important;
            page-break-after: always !important; break-after: page !important;
          }
          .qr-print-sheet.single { grid-template-columns: 112mm !important; }
          .qr-print-sheet:last-child { page-break-after: auto !important; break-after: auto !important; }
          .qr-poster { width: 112mm !important; max-width: none !important; margin: 0 !important; break-inside: avoid !important; page-break-inside: avoid !important; }
          .qr-template-image, .qr-template-code { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          .qr-template-table-number { font-size: 20mm !important; }
        }
      `}</style>
    </div>
  );
};

export default QRCodeGenerator;
