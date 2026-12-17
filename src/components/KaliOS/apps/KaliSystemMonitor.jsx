import React, { useState, useEffect } from 'react';
import './KaliSystemMonitor.css';

const INITIAL_PROCESSES = [
  { pid: 1, user: 'root', name: 'systemd', cpu: 0.1, mem: 0.2, state: 'sleeping' },
  { pid: 412, user: 'root', name: 'NetworkManager', cpu: 0.4, mem: 0.5, state: 'sleeping' },
  { pid: 790, user: 'krishna', name: 'xfce4-panel', cpu: 2.1, mem: 1.4, state: 'running' },
  { pid: 845, user: 'krishna', name: 'xfwm4', cpu: 1.8, mem: 1.1, state: 'running' },
  { pid: 1042, user: 'krishna', name: 'zsh (terminal-sim)', cpu: 0.9, mem: 0.6, state: 'running' },
  { pid: 1120, user: 'krishna', name: 'kali-tools-daemon', cpu: 0.5, mem: 0.8, state: 'sleeping' },
];

const KaliSystemMonitor = () => {
  const [cpuHistory, setCpuHistory] = useState([18, 22, 20, 25, 21, 24, 19, 23, 27, 22]);
  const [ramUsed, setRamUsed] = useState(3.8);
  const [netRx, setNetRx] = useState(42);
  const [netTx, setNetTx] = useState(14);
  const [processes, setProcesses] = useState(INITIAL_PROCESSES);
  const [search, setSearch] = useState('');

  useEffect(() => {
    const timer = setInterval(() => {
      setCpuHistory((prev) => {
        const last = prev[prev.length - 1];
        const next = Math.max(8, Math.min(78, Math.round(last + (Math.random() * 14 - 7))));
        return [...prev.slice(1), next];
      });
      setRamUsed(Number((3.6 + Math.random() * 0.6).toFixed(2)));
      setNetRx(Math.round(25 + Math.random() * 65));
      setNetTx(Math.round(8 + Math.random() * 26));
    }, 1400);
    return () => clearInterval(timer);
  }, []);

  const currentCpu = cpuHistory[cpuHistory.length - 1];
  const filteredProcs = processes.filter((p) =>
    !search.trim() || p.name.toLowerCase().includes(search.toLowerCase()) || String(p.pid).includes(search)
  );

  return (
    <div className="kali-sysmon">
      <div className="ksm-notice">SIMULATED SYSTEM TELEMETRY — BROWSER SANDBOX</div>

      <div className="ksm-cards">
        <div className="ksm-card">
          <div className="ksm-card-head">
            <span>CPU Utilization (8 vCPU)</span>
            <strong className="blue">{currentCpu}%</strong>
          </div>
          <div className="ksm-sparkline">
            {cpuHistory.map((val, idx) => (
              <div key={idx} className="ksm-bar" style={{ height: `${val}%` }} />
            ))}
          </div>
        </div>

        <div className="ksm-card">
          <div className="ksm-card-head">
            <span>Memory (RAM)</span>
            <strong className="green">{ramUsed} / 16.0 GiB</strong>
          </div>
          <div className="ksm-meter"><div style={{ width: `${(ramUsed / 16) * 100}%`, background: '#22c55e' }} /></div>
          <div className="ksm-sub">Swap: 0.0 / 4.0 GiB • Disk (/): 24.2 / 80.0 GiB (32%)</div>
        </div>

        <div className="ksm-card">
          <div className="ksm-card-head">
            <span>Network I/O (eth0 Sim)</span>
            <strong className="cyan">{netRx} KB/s ↓ • {netTx} KB/s ↑</strong>
          </div>
          <div className="ksm-sub">Loopback (lo): 127.0.0.1 • Simulated NAT: 10.0.2.15</div>
        </div>
      </div>

      <div className="ksm-procs">
        <div className="ksm-procs-head">
          <h4>Simulated Processes ({filteredProcs.length})</h4>
          <input
            type="text"
            placeholder="Filter process..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="ksm-table-wrap">
          <table>
            <thead>
              <tr>
                <th>PID</th>
                <th>User</th>
                <th>Process</th>
                <th>CPU%</th>
                <th>MEM%</th>
                <th>State</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredProcs.map((p) => (
                <tr key={p.pid}>
                  <td>{p.pid}</td>
                  <td>{p.user}</td>
                  <td>{p.name}</td>
                  <td>{p.cpu}%</td>
                  <td>{p.mem}%</td>
                  <td><span className={`ksm-state ${p.state}`}>{p.state}</span></td>
                  <td>
                    <button
                      type="button"
                      disabled={p.pid === 1}
                      onClick={() => setProcesses((prev) => prev.filter((x) => x.pid !== p.pid))}
                    >
                      End
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default KaliSystemMonitor;
