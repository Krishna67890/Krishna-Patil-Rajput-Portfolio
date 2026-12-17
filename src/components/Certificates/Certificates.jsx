import React, { useState, useEffect, useCallback, useMemo } from 'react';
import './Certificates.css';
import { usePortfolioVoice } from '../../Hooks/usePortfolioVoice';
import certificatesData from './certificatesData';

const Certificates = ({ searchQuery }) => {
  const { speak, stop } = usePortfolioVoice();
  const [selectedCertIndex, setSelectedCertIndex] = useState(null);
  const [rotation, setRotation] = useState(0);

  const filteredCertificates = useMemo(() =>
    certificatesData.filter(cert => {
      const query = searchQuery.toLowerCase().replace(/[^a-z0-9]/g, '');
      const title = cert.title.toLowerCase().replace(/[^a-z0-9]/g, '');
      const issuer = cert.issuer.toLowerCase().replace(/[^a-z0-9]/g, '');
      const desc = cert.description.toLowerCase().replace(/[^a-z0-9]/g, '');

      return title.includes(query) ||
             issuer.includes(query) ||
             desc.includes(query);
    }), [searchQuery]);

  const openGallery = (cert) => {
    const globalIndex = certificatesData.findIndex(c => c.title === cert.title);
    setSelectedCertIndex(globalIndex);
    setRotation(certificatesData[globalIndex].initialRotation || 0);
  };

  const closeGallery = useCallback(() => {
    setSelectedCertIndex(null);
    setRotation(0);
    stop();
  }, [stop]);

  const navigate = useCallback((direction) => {
    setSelectedCertIndex((prev) => {
      const nextIdx = direction === 'next'
        ? (prev + 1) % certificatesData.length
        : (prev - 1 + certificatesData.length) % certificatesData.length;
      setRotation(certificatesData[nextIdx].initialRotation || 0);
      return nextIdx;
    });
  }, []);

  useEffect(() => {
    if (selectedCertIndex !== null) {
      speak(certificatesData[selectedCertIndex].narration);
    }
  }, [selectedCertIndex, speak]);

  const handleDownload = (e, cert) => {
    e.stopPropagation();
    const link = document.createElement('a');
    link.href = cert.type === 'pdf' ? cert.file : cert.image;
    link.download = `${cert.title.replace(/\s+/g, '_')}_Certificate.${cert.type === 'pdf' ? 'pdf' : 'jpg'}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (filteredCertificates.length === 0 && searchQuery !== "") return null;

  return (
    <section id="certificates" className="certificates-section">
      <div className="container">
        <h2 className="section-title">
          <span className="title-emoji">📜</span>
          <span className="title-text">Official Credentials & Certifications</span>
        </h2>

        <div className="certificates-grid">
          {filteredCertificates.map((cert, index) => (
            <div key={index} className="certificate-card glass-morphism" onClick={() => openGallery(cert)}>
              <div className="certificate-image-container">
                <img
                  src={cert.image}
                  alt={cert.title}
                  className="certificate-img"
                  style={{
                    transform: `${cert.initialRotation ? `rotate(${cert.initialRotation}deg)` : ''} ${cert.initialScale ? `scale(${cert.initialScale})` : ''}`.trim() || 'none'
                  }}
                />
                <div className="card-actions">
                  <button className="action-btn view-btn">🔍 View</button>
                  <button className="action-btn download-btn" onClick={(e) => handleDownload(e, cert)}>📥 Save</button>
                </div>
              </div>
              <div className="certificate-info">
                <span className="issuer">{cert.issuer}</span>
                <h3>{cert.title}</h3>
                <div className={`cert-type-badge ${cert.type === 'pdf' ? 'pdf' : ''}`}>
                  {cert.type === 'pdf' ? 'Official Document' : 'Certified Professional'}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* GALLERY MODAL */}
      {selectedCertIndex !== null && (
        <div className="cert-modal-overlay" onClick={closeGallery}>
          <div className="cert-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="cert-modal-header">
              <div className="cert-modal-controls">
                {certificatesData[selectedCertIndex].type !== 'pdf' && (
                  <button className="cert-control-btn" onClick={() => setRotation(r => (r + 90) % 360)}>🔄 Rotate</button>
                )}
                <button className="cert-control-btn download-highlight" onClick={(e) => handleDownload(e, certificatesData[selectedCertIndex])}>
                   📥 Download Now
                </button>
              </div>
              <button className="cert-modal-close" onClick={closeGallery}>✕</button>
            </div>

            <div className="cert-modal-body">
              <button className="cert-nav-btn prev" onClick={() => navigate('prev')}>❮</button>
              <div className="cert-image-display">
                {certificatesData[selectedCertIndex].type === 'pdf' ? (
                  <div className="pdf-preview-box advanced">
                    <div className="pdf-icon-floating">📄</div>
                    <h4>{certificatesData[selectedCertIndex].title}</h4>
                    <p>Official high-resolution document verified by {certificatesData[selectedCertIndex].issuer}</p>
                    <div className="modal-actions-container">
                      <a
                        href={certificatesData[selectedCertIndex].file}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="pdf-open-btn primary"
                      >
                         🚀 Open in Viewer
                      </a>
                      <button className="pdf-open-btn secondary" onClick={(e) => handleDownload(e, certificatesData[selectedCertIndex])}>
                         📥 Save Offline
                      </button>
                    </div>
                  </div>
                ) : (
                  <img src={certificatesData[selectedCertIndex].image} alt="" className="modal-cert-img" style={{ transform: `rotate(${rotation}deg) scale(${certificatesData[selectedCertIndex].initialScale || 1})` }} />
                )}
              </div>
              <button className="cert-nav-btn next" onClick={() => navigate('next')}>❯</button>
            </div>

            <div className="cert-modal-footer">
              <span className="modal-issuer">{certificatesData[selectedCertIndex].issuer}</span>
              <h3>{certificatesData[selectedCertIndex].title}</h3>
              <p>{certificatesData[selectedCertIndex].description}</p>
              <div className="cert-counter">{selectedCertIndex + 1} / {certificatesData.length}</div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default Certificates;