import React, { useState, useEffect } from 'react';
import './KaliNetworkAnalyzer.css';

const MOCK_PACKETS = [
  { proto: 'TCP', src: '127.0.0.1:51432', dst: '127.0.0.1:80', len: 74, info: '[SYN] Seq=0 Win=65495 (Local Lab)' },
  { proto: 'TCP', src: '127.0.0.1:80', dst: '127.0.0.1:51432', len: 74, info: '[SYN, ACK] Seq=0 Ack=1' },
  { proto: 'HTTP', src: '127.0.0.1:51432', dst: '127.0.0.1:80', len: 148, info: 'GET /api/status HTTP/1.1 (dvwa.local)' },
  { proto: 'HTTP', src: '127.0.0.1:80', dst: '127.0.0.1:51432', len: 294, info: 'HTTP/1.1 200 OK (application/json)' },
  { proto: 'DNS', src: '10.0.2.15:48210', dst: '127.0.0.53:53', len: 68, info: 'Standard query A kali.local' },
  { proto: 'DNS', src: '127.0.0.53:53', dst: '10.0.2.15:48210', len: 84, info: 'Standard query response A 10.0.2.15' },
  { proto: 'UDP', src: '10.0.2.15:68', dst: '10.0.2.2:67', len: 300, info: 'DHCP Request (Simulated NAT Lease)' },
];

const KaliNetworkAnalyzer = () => {
  const [capturing, setCapturing] = useState(true);
  const [protoFilter, setProtoFilter] = useState('ALL');
  const [packets, setPackets] = useState(() =>
    MOCK_PACKETS.map((p, i) => ({ ...p, id: i + 1, time: `0.00${i * 4}` }))
  );
  const [selectedId, setSelectedId] = useState(1);

  useEffect(() => {
    if (!capturing) return;
    const timer = setInterval(() => {
      setPackets((prev) => {
        const template = MOCK_PACKETS[Math.floor(Math.random() * MOCK_PACKETS.length)];
        const nextId = (prev[prev.length - 1]?.id || 0) + 1;
        const nextList = [
          ...prev.slice(-39),
          { ...template, id: nextId, time: (nextId * 0.12).toFixed(3) },
        ];
        return nextList;
      });
    }, 1500);
    return () => clearInterval(timer);
  }, [capturing]);

  const visible = packets.filter((p) => protoFilter === 'ALL' || p.proto === protoFilter);
  const activePkt = visible.find((p) => p.id === selectedId) || visible[visible.length - 1];

  return (
    <div className="kali-net">
      <div className="kna-top">
        <div>
          <strong>Simulated Network &amp; Packet Analyzer</strong>
          <span>Interfaces: lo (127.0.0.1) • eth0 (10.0.2.15/24) • Lab Sandbox</span>
        </div>
        <div className="kna-controls">
          <select value={protoFilter} onChange={(e) => setProtoFilter(e.target.value)} aria-label="Protocol filter">
            <option value="ALL">ALL Protocols</option>
            <option value="TCP">TCP</option>
            <option value="HTTP">HTTP</option>
            <option value="DNS">DNS</option>
            <option value="UDP">UDP</option>
          </select>
          <button type="button" onClick={() => setCapturing((c) => !c)}>
            {capturing ? '⏸ Pause' : '▶ Resume'}
          </button>
          <button type="button" onClick={() => setPackets([])}>Clear</button>
        </div>
      </div>

      <div className="kna-ifaces">
        <div className="kna-iface"><strong>lo</strong><span>127.0.0.1/8 • UP</span></div>
        <div className="kna-iface"><strong>eth0</strong><span>10.0.2.15/24 • NAT Sim</span></div>
        <div className="kna-iface"><strong>Gateway</strong><span>10.0.2.2 • Reachable</span></div>
      </div>

      <div className="kna-table-wrap">
        <table>
          <thead>
            <tr>
              <th>No.</th>
              <th>Time</th>
              <th>Source</th>
              <th>Destination</th>
              <th>Proto</th>
              <th>Len</th>
              <th>Info</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((pkt) => (
              <tr
                key={pkt.id}
                className={activePkt?.id === pkt.id ? 'selected' : ''}
                onClick={() => setSelectedId(pkt.id)}
              >
                <td>{pkt.id}</td>
                <td>{pkt.time}</td>
                <td>{pkt.src}</td>
                <td>{pkt.dst}</td>
                <td><span className={`kna-proto ${pkt.proto.toLowerCase()}`}>{pkt.proto}</span></td>
                <td>{pkt.len}</td>
                <td>{pkt.info}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {activePkt && (
        <div className="kna-inspector">
          <strong>Packet #{activePkt.id} Inspector:</strong> {activePkt.proto} | {activePkt.src} → {activePkt.dst} | {activePkt.info}
        </div>
      )}
    </div>
  );
};

export default KaliNetworkAnalyzer;
