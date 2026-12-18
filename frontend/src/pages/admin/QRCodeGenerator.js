import React, { useState, useRef, useEffect, useMemo } from 'react';
import QRCode from 'react-qr-code';
import api from '../../utils/api';
import { notifySuccess, notifyError } from '../../utils/notify';
import { Printer, X, ChevronLeft, ChevronRight } from 'lucide-react';

const QR_TEMPLATE = `${process.env.PUBLIC_URL || ''}/images/table-qr-template.png`;

const QRCodeGenerator = () => {
  const [startNum, setStartNum] = useState(1);
  const [endNum, setEndNum] = useState(10);
  const [baseUrl, setBaseUrl] = useState(
    () => localStorage.getItem('qr_base_url') || ''
  );
  const [detectedIp, setDetectedIp] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const printRef = useRef();
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [printStartNum, setPrintStartNum] = useState('1');
  const [printEndNum, setPrintEndNum] = useState('10');
  const [printTables, setPrintTables] = useState([]);
  const [isPrintPending, setIsPrintPending] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const [settingsRes, infoRes] = await Promise.allSettled([
          api.get('/settings'),
          api.get('/server-info')
        ]);

        let serverIp = '';

        if (
          infoRes.status === 'fulfilled' &&
          infoRes.value.data?.primaryIp
        ) {
          serverIp = infoRes.value.data.primaryIp;
          setDetectedIp(serverIp);
        }

        const localSaved = localStorage.getItem('qr_base_url');

        const dbSaved =
          settingsRes.status === 'fulfilled'
            ? settingsRes.value.data?.table_qr_base_url
            : null;

        const publicEnvUrl = process.env.REACT_APP_PUBLIC_URL
          ? String(process.env.REACT_APP_PUBLIC_URL).replace(/\/+$/, '')
          : '';
        const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
        const currentPort = window.location.port ? `:${window.location.port}` : '';

        if (dbSaved) {
          setBaseUrl(dbSaved);
          localStorage.setItem('qr_base_url', dbSaved);
        } else if (localSaved) {
          setBaseUrl(localSaved);
        } else if (publicEnvUrl) {
          setBaseUrl(publicEnvUrl);
          localStorage.setItem('qr_base_url', publicEnvUrl);
        } else if (!isLocalhost) {
          setBaseUrl(window.location.origin);
          localStorage.setItem('qr_base_url', window.location.origin);
        } else if (serverIp && serverIp !== 'localhost') {
          const auto = `${window.location.protocol}//${serverIp}${currentPort}`;
          setBaseUrl(auto);
          localStorage.setItem('qr_base_url', auto);
        }
      } catch (err) {
        console.error('Error fetching QR config:', err);
      }
    };

    fetchConfig();
  }, []);

  const handleBaseUrlChange = (value) => {
    setBaseUrl(value);
    localStorage.setItem('qr_base_url', value);
  };

  const handleUseDetectedIp = () => {
    if (!detectedIp) return;

    const currentPort = window.location.port ? `:${window.location.port}` : '';
    const url = `${window.location.protocol}//${detectedIp}${currentPort}`;

    setBaseUrl(url);
    localStorage.setItem('qr_base_url', url);
    saveToDatabase(url);
  };

  const saveToDatabase = async (urlToSave = baseUrl) => {
    if (!urlToSave.trim()) {
      notifyError('Base URL tidak boleh kosong!');
      return;
    }

    setIsSaving(true);

    try {
      localStorage.setItem('qr_base_url', urlToSave);

      await api.put('/settings', {
        table_qr_base_url: urlToSave
      });

      notifySuccess('Base URL berhasil disimpan!');
    } catch (err) {
      notifyError(
        'Gagal menyimpan: ' +
        (err.response?.data?.error || err.message)
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handlePrint = () => {
    const parsedStart = Number(startNum);
    const parsedEnd = Number(endNum);
    if (!Number.isInteger(parsedStart) || !Number.isInteger(parsedEnd) || parsedStart < 1 || parsedEnd < parsedStart) {
      notifyError('Rentang meja tidak valid. Nomor akhir harus sama dengan atau lebih besar dari nomor awal.');
      return;
    }
    setPrintStartNum(String(parsedStart));
    setPrintEndNum(String(parsedEnd));
    setShowPrintModal(true);
  };

  const start = parseInt(startNum, 10) || 1;
  const end = parseInt(endNum, 10) || start;

  const totalTables = start >= 1 && end >= start ? (end - start + 1) : 0;
  const totalPages = Math.max(1, Math.ceil(totalTables / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);

  useEffect(() => {
    setCurrentPage(1);
  }, [startNum, endNum, pageSize]);

  const paginatedTables = useMemo(() => {
    if (totalTables === 0) return [];
    const pageStart = start + (safePage - 1) * pageSize;
    const pageEnd = Math.min(end, pageStart + pageSize - 1);
    const list = [];
    for (let i = pageStart; i <= pageEnd; i++) {
      list.push(i);
    }
    return list;
  }, [start, end, totalTables, safePage, pageSize]);

  const pageNumbers = useMemo(() => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, idx) => idx + 1);
    }
    const pages = [1];
    const windowStart = Math.max(2, safePage - 1);
    const windowEnd = Math.min(totalPages - 1, safePage + 1);
    if (windowStart > 2) pages.push('ellipsis-start');
    for (let p = windowStart; p <= windowEnd; p++) pages.push(p);
    if (windowEnd < totalPages - 1) pages.push('ellipsis-end');
    pages.push(totalPages);
    return pages;
  }, [totalPages, safePage]);

  const printStart = Number(printStartNum);
  const printEnd = Number(printEndNum);
  const validPrintRange =
    printStartNum.trim() !== '' &&
    printEndNum.trim() !== '' &&
    Number.isInteger(printStart) &&
    Number.isInteger(printEnd) &&
    printStart >= 1 &&
    printEnd >= printStart;

  const selectedPrintCount = validPrintRange ? (printEnd - printStart + 1) : 0;

  const printSheets = useMemo(() => {
    const sheets = [];
    for (let i = 0; i < printTables.length; i += 2) {
      sheets.push(printTables.slice(i, i + 2));
    }
    return sheets;
  }, [printTables]);

  const handleConfirmPrint = () => {
    if (!validPrintRange) {
      notifyError('Rentang nomor meja tidak valid!');
      return;
    }

    if (!baseUrl.trim()) {
      notifyError('Base URL tidak boleh kosong!');
      return;
    }

    const tablesToPrint = Array.from(
      { length: printEnd - printStart + 1 },
      (_, index) => printStart + index
    );
    setPrintTables(tablesToPrint);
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

    const printTimer = window.setTimeout(() => {
      window.print();
    }, 250);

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

  const renderPoster = (num) => {
    const qrValue = `${(baseUrl || '').replace(/\/+$/, '')}/customer/menu?table=${num}`;
    const formattedTableNumber = String(num).padStart(2, '0');

    return (
      <div key={num} className="qr-poster">
        <div className="qr-template-poster">
          <img
            className="qr-template-image"
            src={QR_TEMPLATE}
            alt={`Template QR Code Billion Coffee meja ${formattedTableNumber}`}
            draggable="false"
          />

          <div className="qr-template-table-number" aria-label={`Meja ${formattedTableNumber}`}>
            {formattedTableNumber}
          </div>

          <div className="qr-template-code">
            <QRCode
              value={qrValue}
              size={360}
              bgColor="#ffffff"
              fgColor="#000000"
              level="M"
              style={{
                display: 'block',
                width: '100%',
                height: '100%'
              }}
            />
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="qr-page">


      <h3 className="qr-page-heading d-print-none">
        Kelola QR Code Meja
      </h3>


      <div className="qr-config-card d-print-none">

        <div className="qr-info-box">
          <div>
            <strong>Penting:</strong> Pastikan Base URL menggunakan{' '}
            <span className="gold-text">IP Address</span> komputer Anda,
            bukan localhost, agar QR dapat discan oleh HP pelanggan
            yang terhubung di WiFi yang sama.
          </div>

          {detectedIp && (
            <div className="detected-ip">
              IP terdeteksi:{' '}
              <button
                type="button"
                onClick={handleUseDetectedIp}
              >
                {detectedIp}
              </button>
            </div>
          )}
        </div>

        <div className="qr-config-row">


          <div className="config-field base-url-field">
            <label>Base URL (Frontend)</label>

            <input
              type="text"
              placeholder={process.env.REACT_APP_PUBLIC_URL || window.location.origin}
              value={baseUrl}
              onChange={(e) => handleBaseUrlChange(e.target.value)}
            />
          </div>


          <div className="config-field number-field">
            <label>Mulai Meja No.</label>

            <input
              type="number"
              min="1"
              value={startNum}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                let value = e.target.value;

                if (
                  value.length > 1 &&
                  value.startsWith('0')
                ) {
                  value = value.replace(/^0+/, '');
                }

                setStartNum(value);
              }}
            />
          </div>


          <div className="config-field number-field">
            <label>Sampai Meja No.</label>

            <input
              type="number"
              min="1"
              value={endNum}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                let value = e.target.value;

                if (
                  value.length > 1 &&
                  value.startsWith('0')
                ) {
                  value = value.replace(/^0+/, '');
                }

                setEndNum(value);
              }}
            />
          </div>


          <div className="qr-config-actions">

            <button
              type="button"
              className="save-btn"
              onClick={() => saveToDatabase(baseUrl)}
              disabled={isSaving}
            >
              {isSaving ? 'Menyimpan...' : 'Simpan'}
            </button>

            <button
              type="button"
              className="print-btn"
              onClick={handlePrint}
            >
              <Printer size={15} />
              Cetak QR Codes
            </button>

          </div>
        </div>
      </div>


      {totalTables > 0 && (
        <div className="qr-pagination-toolbar d-print-none">
          <div className="qr-pagination-info">
            Menampilkan <strong>Meja {paginatedTables[0]} – {paginatedTables[paginatedTables.length - 1]}</strong> dari{' '}
            <strong>{totalTables} meja</strong> (Halaman {safePage} dari {totalPages})
          </div>
          <div className="qr-pagination-per-page">
            <label htmlFor="qr-page-size">Per halaman:</label>
            <select
              id="qr-page-size"
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
            >
              <option value={12}>12 QR</option>
              <option value={24}>24 QR</option>
              <option value={48}>48 QR</option>
            </select>
          </div>
        </div>
      )}

      <div
        ref={printRef}
        id="printable-area"
        className="qr-grid"
      >
        {paginatedTables.map(renderPoster)}
      </div>

      {totalPages > 1 && (
        <nav className="qr-pagination-bar d-print-none" aria-label="Navigasi halaman QR Code">
          <button
            type="button"
            className="qr-page-btn"
            onClick={() => {
              setCurrentPage((p) => Math.max(1, p - 1));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            disabled={safePage <= 1}
          >
            <ChevronLeft size={15} />
            Sebelumnya
          </button>

          <div className="qr-page-numbers">
            {pageNumbers.map((item) => {
              if (typeof item !== 'number') {
                return <span key={item} className="qr-page-ellipsis">…</span>;
              }
              return (
                <button
                  key={item}
                  type="button"
                  className={`qr-page-num ${item === safePage ? 'active' : ''}`}
                  onClick={() => {
                    setCurrentPage(item);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  {item}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            className="qr-page-btn"
            onClick={() => {
              setCurrentPage((p) => Math.min(totalPages, p + 1));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            disabled={safePage >= totalPages}
          >
            Berikutnya
            <ChevronRight size={15} />
          </button>
        </nav>
      )}


      <div id="qr-selected-print-area" className="qr-print-only">
        {printSheets.map((sheet, index) => (
          <div
            key={index}
            className={`qr-print-sheet ${sheet.length === 1 ? 'single' : ''}`}
          >
            {sheet.map(renderPoster)}
          </div>
        ))}
      </div>


      {showPrintModal && (
        <div
          className="qr-print-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setShowPrintModal(false);
            }
          }}
        >
          <div
            className="qr-print-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="qrPrintModalTitle"
          >
            <div className="qr-print-modal-header">
              <div className="qr-print-modal-heading">
                <div className="qr-print-modal-icon">
                  <Printer size={19} />
                </div>
                <div>
                  <h4 id="qrPrintModalTitle">Cetak QR Code Meja</h4>
                  <p>Pilih rentang meja yang ingin dicetak.</p>
                </div>
              </div>

              <button
                type="button"
                className="qr-print-modal-close"
                onClick={() => setShowPrintModal(false)}
                aria-label="Tutup popup"
              >
                <X size={19} />
              </button>
            </div>

            <div className="qr-print-modal-body">
              <div className="qr-print-modal-fields">
                <div className="qr-print-modal-field">
                  <label htmlFor="qr-print-start">Dari Meja No.</label>
                  <input
                    id="qr-print-start"
                    type="number"
                    min="1"
                    value={printStartNum}
                    onChange={(event) => setPrintStartNum(event.target.value)}
                    onFocus={(event) => event.target.select()}
                    autoFocus
                  />
                </div>

                <span className="qr-print-modal-separator">sampai</span>

                <div className="qr-print-modal-field">
                  <label htmlFor="qr-print-end">Sampai Meja No.</label>
                  <input
                    id="qr-print-end"
                    type="number"
                    min="1"
                    value={printEndNum}
                    onChange={(event) => setPrintEndNum(event.target.value)}
                    onFocus={(event) => event.target.select()}
                  />
                </div>
              </div>

              {!validPrintRange && (
                <p className="qr-print-modal-error">
                  Nomor meja harus minimal 1 dan nomor akhir tidak boleh lebih kecil dari nomor awal.
                </p>
              )}

              <div className="qr-print-modal-summary">
                <div>
                  <span>Total QR dipilih</span>
                  <strong>{selectedPrintCount} Meja</strong>
                </div>
                <div>
                  <span>Estimasi lembar A4</span>
                  <strong>{Math.ceil(selectedPrintCount / 2)} Halaman</strong>
                </div>
              </div>

              <p className="qr-print-modal-note">
                Maksimal 2 poster dalam satu lembar A4 landscape. Hanya nomor meja yang dipilih yang akan dicetak.
              </p>
            </div>

            <div className="qr-print-modal-actions">
              <button
                type="button"
                className="qr-print-cancel"
                onClick={() => setShowPrintModal(false)}
              >
                Batal
              </button>

              <button
                type="button"
                className="qr-print-confirm"
                onClick={handleConfirmPrint}
                disabled={!validPrintRange || !baseUrl.trim()}
              >
                <Printer size={15} />
                Cetak QR Codes
              </button>
            </div>
          </div>
        </div>
      )}


      <style>{`

        /* =========================
           ADMIN PAGE
        ========================= */

        .qr-page {
          min-height: 100vh;
          padding: 28px 32px 60px;
          background: #0a0a0a;
          color: #f5f5f5;
        }

        .qr-page-heading {
          color: #ffffff;
          font-size: 1.45rem;
          font-weight: 700;
          margin: 0 0 20px;
        }

        .qr-config-card {
          padding: 20px 24px;
          margin-bottom: 30px;
          border: 1px solid #262626;
          border-radius: 14px;
          background: #141414;
        }

        .qr-info-box {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 18px;
          padding: 12px 16px;
          margin-bottom: 20px;
          border: 1px solid #333333;
          border-radius: 8px;
          background: #1a1a1a;
          color: #a3a3a3;
          font-size: 13px;
          line-height: 1.6;
        }

        .qr-info-box strong {
          color: #ffffff;
        }

        .gold-text {
          color: #ffffff;
          font-weight: 600;
        }

        .detected-ip {
          white-space: nowrap;
        }

        .detected-ip button {
          background: transparent;
          border: none;
          padding: 0;
          color: #ffffff;
          font-size: 13px;
          font-weight: 700;
          text-decoration: underline;
          cursor: pointer;
        }

        .qr-config-row {
          display: flex;
          align-items: flex-end;
          gap: 16px;
          flex-wrap: wrap;
        }

        .config-field {
          min-width: 0;
        }

        .base-url-field {
          flex: 1 1 300px;
        }

        .number-field {
          flex: 0 0 140px;
        }

        .config-field label {
          display: block;
          margin-bottom: 7px;
          color: #a3a3a3;
          font-size: 12px;
          font-weight: 600;
        }

        .config-field input {
          width: 100%;
          height: 40px;
          padding: 0 13px;
          border: 1px solid #333333;
          border-radius: 8px;
          outline: none;
          background: #0f0f0f;
          color: #f5f5f5;
          font-size: 13px;
          box-sizing: border-box;
        }

        .config-field input:focus {
          border-color: #ffffff;
        }

        .qr-config-actions {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .save-btn,
        .print-btn {
          height: 40px;
          padding: 0 18px;
          border-radius: 8px;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          transition: all 0.2s ease;
        }

        .save-btn {
          border: 1px solid #404040;
          background: #1f1f1f;
          color: #e5e5e5;
        }

        .save-btn:hover {
          background: #333333;
          color: #ffffff;
        }

        .save-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .print-btn {
          border: none;
          background: #ffffff;
          color: #0a0a0a;
        }

        .print-btn:hover {
          background: #e5e5e5;
        }


        /* =========================
           QR POSTER TEMPLATE
        ========================= */

        .qr-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          width: 100%;
          max-width: 1600px;
          margin: 0 auto;
          justify-content: stretch;
          align-items: start;
          gap: 20px;
        }

        .qr-pagination-toolbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 12px;
          max-width: 1600px;
          margin: 0 auto 18px;
          padding: 12px 16px;
          border: 1px solid #262626;
          border-radius: 10px;
          background: #141414;
          font-size: 13px;
          color: #a3a3a3;
        }

        .qr-pagination-info strong {
          color: #ffffff;
        }

        .qr-pagination-per-page {
          display: inline-flex;
          align-items: center;
          gap: 8px;
        }

        .qr-pagination-per-page select {
          height: 34px;
          padding: 0 10px;
          border-radius: 7px;
          border: 1px solid #333333;
          background: #0f0f0f;
          color: #ffffff;
          font-size: 12.5px;
          font-weight: 600;
          outline: none;
          cursor: pointer;
        }

        .qr-pagination-bar {
          display: flex;
          align-items: center;
          justify-content: center;
          flex-wrap: wrap;
          gap: 10px;
          max-width: 1600px;
          margin: 26px auto 0;
        }

        .qr-page-numbers {
          display: inline-flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 6px;
        }

        .qr-page-btn,
        .qr-page-num {
          min-height: 36px;
          padding: 0 13px;
          border-radius: 8px;
          border: 1px solid #333333;
          background: #141414;
          color: #e5e5e5;
          font-size: 13px;
          font-weight: 600;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .qr-page-num {
          min-width: 36px;
          padding: 0 10px;
        }

        .qr-page-btn:hover:not(:disabled),
        .qr-page-num:hover:not(.active) {
          border-color: #ffffff;
          color: #ffffff;
          background: #1f1f1f;
        }

        .qr-page-num.active {
          background: #ffffff;
          border-color: #ffffff;
          color: #0a0a0a;
          font-weight: 800;
        }

        .qr-page-btn:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }

        .qr-page-ellipsis {
          padding: 0 6px;
          color: #737373;
          font-weight: 700;
        }

        .qr-poster {
          position: relative;
          width: 100%;
          max-width: none;
          min-width: 0;
          aspect-ratio: 3 / 4;
          margin: 0;
          container-type: inline-size;
          break-inside: avoid;
          page-break-inside: avoid;
        }

        .qr-template-poster {
          position: relative;
          width: 100%;
          height: 100%;
          overflow: hidden;
          background: #0a0a0a;
        }

        .qr-template-image {
          display: block;
          width: 100%;
          height: 100%;
          object-fit: fill;
          user-select: none;
          -webkit-user-drag: none;
        }

        .qr-template-table-number {
          position: absolute;
          top: 15.7%;
          left: 50%;
          width: 42%;
          transform: translateX(-50%);
          color: #fff;
          font-family: Arial, Helvetica, sans-serif;
          font-size: clamp(42px, 17.5cqw, 92px);
          font-weight: 900;
          line-height: 0.9;
          letter-spacing: -0.055em;
          text-align: center;
          white-space: nowrap;
          text-shadow: 1px 2px 3px rgba(0, 0, 0, 0.25);
          pointer-events: none;
        }

        .qr-template-code {
          position: absolute;
          top: 30.3%;
          left: 32%;
          width: 36%;
          aspect-ratio: 1 / 1;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 5.2%;
          box-sizing: border-box;
          overflow: hidden;
          border-radius: 5%;
          background: #fff;
        }

        .qr-template-code svg {
          display: block;
          width: 100%;
          height: 100%;
        }

        @media screen and (max-width: 1200px) {
          .qr-grid {
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 18px;
          }
        }

        @media screen and (max-width: 900px) {
          .qr-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 18px;
          }
        }

        @media screen and (max-width: 560px) {
          .qr-grid {
            grid-template-columns: minmax(0, 1fr);
            gap: 18px;
          }

          .qr-poster {
            width: 100%;
            max-width: 100%;
          }

          .qr-template-table-number {
            font-size: 17.5cqw;
          }
        }


        /* =========================
           PRINT RANGE POPUP
        ========================= */

        .qr-print-only {
          display: none;
        }

        .qr-print-modal-overlay {
          position: fixed;
          inset: 0;
          z-index: 2000;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
          background: rgba(0, 0, 0, 0.76);
          backdrop-filter: blur(5px);
        }

        .qr-print-modal {
          width: 100%;
          max-width: 470px;
          overflow: hidden;
          border: 1px solid #333333;
          border-radius: 16px;
          background: #141414;
          box-shadow: 0 20px 65px rgba(0,0,0,0.7);
          animation: qrModalAppear 0.18s ease-out;
        }

        @keyframes qrModalAppear {
          from { opacity: 0; transform: translateY(8px) scale(0.985); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }

        .qr-print-modal-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 20px 22px;
          border-bottom: 1px solid #262626;
        }

        .qr-print-modal-heading {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .qr-print-modal-icon {
          width: 40px;
          height: 40px;
          min-width: 40px;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #ffffff;
          background: rgba(255,255,255,0.1);
          border: 1px solid rgba(255,255,255,0.25);
          border-radius: 10px;
        }

        .qr-print-modal-heading h4 {
          margin: 0 0 5px;
          color: #ffffff;
          font-size: 15px;
          font-weight: 700;
        }

        .qr-print-modal-heading p {
          margin: 0;
          color: #a3a3a3;
          font-size: 12px;
        }

        .qr-print-modal-close {
          width: 34px;
          height: 34px;
          min-width: 34px;
          display: flex;
          align-items: center;
          justify-content: center;
          border: 1px solid #333333;
          border-radius: 8px;
          background: #1f1f1f;
          color: #a3a3a3;
          cursor: pointer;
        }

        .qr-print-modal-close:hover {
          background: #333333;
          color: #ffffff;
        }

        .qr-print-modal-body {
          padding: 22px;
        }

        .qr-print-modal-fields {
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
          align-items: end;
          gap: 12px;
        }

        .qr-print-modal-field {
          min-width: 0;
        }

        .qr-print-modal-field label {
          display: block;
          margin-bottom: 8px;
          color: #d4d4d4;
          font-size: 12px;
          font-weight: 600;
        }

        .qr-print-modal-field input {
          width: 100%;
          height: 44px;
          padding: 0 12px;
          box-sizing: border-box;
          border: 1px solid #333333;
          border-radius: 8px;
          outline: none;
          background: #0f0f0f;
          color: #f5f5f5;
          font-size: 14px;
        }

        .qr-print-modal-field input:focus {
          border-color: #ffffff;
        }

        .qr-print-modal-separator {
          padding-bottom: 14px;
          color: #737373;
          font-size: 12px;
        }

        .qr-print-modal-error {
          margin: 12px 0 0;
          padding: 9px 11px;
          border: 1px solid rgba(255,255,255,0.3);
          border-radius: 7px;
          background: rgba(255,255,255,0.08);
          color: #e5e5e5;
          font-size: 11.5px;
          line-height: 1.5;
        }

        .qr-print-modal-summary {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px;
          margin-top: 20px;
          padding: 14px;
          border: 1px solid #262626;
          border-radius: 9px;
          background: #0f0f0f;
        }

        .qr-print-modal-summary div {
          display: flex;
          flex-direction: column;
          gap: 5px;
        }

        .qr-print-modal-summary span {
          color: #a3a3a3;
          font-size: 11px;
        }

        .qr-print-modal-summary strong {
          color: #ffffff;
          font-size: 16px;
          font-weight: 700;
        }

        .qr-print-modal-note {
          margin: 13px 0 0;
          color: #737373;
          font-size: 11px;
          line-height: 1.55;
        }

        .qr-print-modal-actions {
          display: flex;
          justify-content: flex-end;
          gap: 9px;
          padding: 15px 22px 20px;
          border-top: 1px solid #262626;
        }

        .qr-print-cancel,
        .qr-print-confirm {
          min-height: 39px;
          padding: 0 16px;
          border-radius: 8px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          font-size: 12.5px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .qr-print-cancel {
          border: 1px solid #333333;
          background: #1f1f1f;
          color: #d4d4d4;
        }

        .qr-print-cancel:hover {
          background: #333333;
        }

        .qr-print-confirm {
          border: none;
          background: linear-gradient(110deg, #d4d4d4, #ffffff, #e5e5e5);
          color: #0a0a0a;
        }

        .qr-print-confirm:hover:not(:disabled) {
          filter: brightness(1.08);
        }

        .qr-print-confirm:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }

        @media screen and (max-width: 480px) {
          .qr-print-modal-overlay {
            padding: 14px;
          }

          .qr-print-modal-header,
          .qr-print-modal-body {
            padding-left: 17px;
            padding-right: 17px;
          }

          .qr-print-modal-actions {
            padding-left: 17px;
            padding-right: 17px;
          }
        }


        /* =========================
           PRINT
        ========================= */

        @media print {
          @page {
            size: A4 landscape;
            margin: 8mm;
          }

          html,
          body {
            margin: 0 !important;
            padding: 0 !important;
            background: #fff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          /* Sembunyikan seluruh halaman, termasuk Navbar dan preview utama. */
          body * {
            visibility: hidden !important;
          }

          /* Tampilkan hanya poster yang dipilih melalui popup. */
          #qr-selected-print-area,
          #qr-selected-print-area * {
            visibility: visible !important;
          }

          #qr-selected-print-area {
            display: block !important;
            position: absolute !important;
            top: 0 !important;
            left: 0 !important;
            width: 281mm !important;
            max-width: none !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #fff !important;
          }

          .qr-print-sheet {
            width: 281mm !important;
            height: 194mm !important;
            padding: 0 !important;
            margin: 0 !important;
            display: grid !important;
            grid-template-columns: repeat(2, 130mm) !important;
            align-items: center !important;
            justify-content: center !important;
            justify-items: center !important;
            gap: 8mm !important;
            overflow: hidden !important;
            background: #fff !important;
            page-break-after: always !important;
            break-after: page !important;
          }

          .qr-print-sheet.single {
            grid-template-columns: 130mm !important;
          }

          .qr-print-sheet.single .qr-poster {
            width: 130mm !important;
          }

          .qr-print-sheet:last-child {
            page-break-after: auto !important;
            break-after: auto !important;
          }

          .qr-poster {
            width: 130mm !important;
            max-width: none !important;
            margin: 0 !important;
            aspect-ratio: 3 / 4 !important;
            break-inside: avoid !important;
            page-break-inside: avoid !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          .qr-template-poster,
          .qr-template-image,
          .qr-template-code,
          .qr-template-table-number {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          .qr-template-image {
            object-fit: fill !important;
          }

          .qr-template-table-number {
            font-size: 20cqw !important;
          }
        }
      `}</style>
    </div>
  );
};


export default QRCodeGenerator;
