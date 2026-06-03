
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { predictFraud, fetchMetrics, fetchHistory, uploadCsv, getDownloadFullUrl, getDownloadFraudUrl } from '../api';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { Activity, ShieldCheck, Database, LayoutDashboard, AlertOctagon, History, UploadCloud, Download, FileText, Info } from 'lucide-react';

const COLORS = ['#10b981', '#ef4444', '#f59e0b', '#6366f1'];

const Dashboard = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('simulator');
  const username = localStorage.getItem('username');

  // Simulator State
  const [formData, setFormData] = useState({
    amount: '', 'oldbalanceOrg': '', 'newbalanceOrig': '', 'oldbalanceDest': '', 'newbalanceDest': '', 'type': 'TRANSFER'
  });
  const [result, setResult] = useState(null);
  const [fraudReason, setFraudReason] = useState("");
  const [loading, setLoading] = useState(false);

  // Analytics State
  const [metrics, setMetrics] = useState(null);
  const [metricsLoading, setMetricsLoading] = useState(false);

  // History State
  const [historyLogs, setHistoryLogs] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Batch Processing State
  const [batchFile, setBatchFile] = useState(null);
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchResult, setBatchResult] = useState(null);

  useEffect(() => {
    if (!localStorage.getItem('auth') || !username) {
      navigate('/');
    }
  }, [navigate]);

  useEffect(() => {
    if (activeTab === 'analytics' && !metrics) {
      loadMetrics();
    }
    if (activeTab === 'history') {
      loadHistory();
    }
  }, [activeTab]);

  const loadMetrics = async () => {
    setMetricsLoading(true);
    try {
      const res = await fetchMetrics();
      setMetrics(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setMetricsLoading(false);
    }
  };

  const loadHistory = async () => {
    setHistoryLoading(true);
    try {
      const res = await fetchHistory(username);
      setHistoryLogs(res.data.history);
    } catch (err) {
      console.error(err);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('auth');
    localStorage.removeItem('username');
    navigate('/');
  };

  const handleChange = (e) => setFormData({ ...formData, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true); setResult(null);
    try {
      const payload = { ...formData, username };
      ['amount', 'oldbalanceOrg', 'newbalanceOrig', 'oldbalanceDest', 'newbalanceDest'].forEach(k => {
        payload[k] = parseFloat(payload[k] || 0);
      });
      const res = await predictFraud(payload);
      setResult(res.data.is_fraud);
      setFraudReason(res.data.reason || "");
    } catch (err) {
      alert('Error predicting fraud. Ensure backend is running.');
    } finally {
      setLoading(false);
    }
  };

  const handleBatchFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setBatchFile(e.target.files[0]);
    }
  };

  const handleBatchSubmit = async (e) => {
    e.preventDefault();
    if (!batchFile) return;
    setBatchLoading(true);
    setBatchResult(null);
    try {
      const formData = new FormData();
      formData.append('file', batchFile);
      const res = await uploadCsv(formData);
      setBatchResult(res.data);
    } catch (err) {
      alert('Error processing file. ' + (err.response?.data?.detail || err.message));
    } finally {
      setBatchLoading(false);
    }
  };

  return (
    <div>
      <div className="nav-bar">
        <div className="nav-logo" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <ShieldCheck size={28} color="#6366f1" /> ShieldGuard
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Welcome, <strong>{username}</strong></span>
          <button onClick={handleLogout} className="logout-btn">Log Out</button>
        </div>
      </div>

      <div className="dashboard-container">
        <div className="tabs-container">
          <button className={`tab-btn ${activeTab === 'simulator' ? 'active' : ''}`} onClick={() => setActiveTab('simulator')}>
            <Activity size={18} style={{ marginRight: '8px', verticalAlign: 'middle' }} /> Simulator
          </button>
          <button className={`tab-btn ${activeTab === 'history' ? 'active' : ''}`} onClick={() => setActiveTab('history')}>
            <History size={18} style={{ marginRight: '8px', verticalAlign: 'middle' }} /> Test History
          </button>
          <button className={`tab-btn ${activeTab === 'analytics' ? 'active' : ''}`} onClick={() => setActiveTab('analytics')}>
            <LayoutDashboard size={18} style={{ marginRight: '8px', verticalAlign: 'middle' }} /> Model Analytics
          </button>
          <button className={`tab-btn ${activeTab === 'batch' ? 'active' : ''}`} onClick={() => setActiveTab('batch')}>
            <UploadCloud size={18} style={{ marginRight: '8px', verticalAlign: 'middle' }} /> Batch Processing
          </button>
        </div>

        {activeTab === 'simulator' && (
          <div className="dashboard-grid">
            <div className="glass-panel card">
              <h3 className="card-title"><Database size={20} /> Manual Entry</h3>
              <form onSubmit={handleSubmit}>
                <div className="form-group">
                  <label className="form-label">Transaction Type</label>
                  <select className="form-input" name="type" value={formData.type} onChange={handleChange}>
                    <option value="TRANSFER">Transfer</option>
                    <option value="CASH_OUT">Cash Out</option>
                    <option value="PAYMENT">Payment</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Transaction Amount</label>
                  <input type="number" className="form-input" name="amount" value={formData.amount} onChange={handleChange} required />
                </div>
                <div style={{ display: 'flex', gap: '1rem' }}>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      Old Balance (Origin)
                      <div className="tooltip-container">
                        <Info size={14} style={{ cursor: 'help' }} />
                        <span className="tooltip-text">Sender amount before transaction</span>
                      </div>
                    </label>
                    <input type="number" className="form-input" name="oldbalanceOrg" value={formData.oldbalanceOrg} onChange={handleChange} required />
                  </div>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      New Balance (Origin)
                      <div className="tooltip-container">
                        <Info size={14} style={{ cursor: 'help' }} />
                        <span className="tooltip-text">Sender amount after transaction</span>
                      </div>
                    </label>
                    <input type="number" className="form-input" name="newbalanceOrig" value={formData.newbalanceOrig} onChange={handleChange} required />
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '1rem' }}>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      Old Balance (Dest)
                      <div className="tooltip-container">
                        <Info size={14} style={{ cursor: 'help' }} />
                        <span className="tooltip-text">Recipient amount before transaction</span>
                      </div>
                    </label>
                    <input type="number" className="form-input" name="oldbalanceDest" value={formData.oldbalanceDest} onChange={handleChange} required />
                  </div>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      New Balance (Dest)
                      <div className="tooltip-container">
                        <Info size={14} style={{ cursor: 'help' }} />
                        <span className="tooltip-text">Recipient amount after transaction</span>
                      </div>
                    </label>
                    <input type="number" className="form-input" name="newbalanceDest" value={formData.newbalanceDest} onChange={handleChange} required />
                  </div>
                </div>
                <button type="submit" className="btn-primary" disabled={loading}>
                  {loading ? 'Analyzing...' : 'Analyze Transaction'}
                </button>
              </form>
            </div>

            <div className="glass-panel card flex-center" style={{ display: 'flex', flexDirection: 'column' }}>
              <h3 className="card-title"><AlertOctagon size={20} /> AI Analysis Result</h3>
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {result === null ? (
                  <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                    <ShieldCheck size={80} opacity={0.3} style={{ margin: '0 auto 1rem auto', display: 'block' }} />
                    <p>Input transaction details to analyze risk.</p>
                  </div>
                ) : (
                  <div className={`result-box ${result ? 'result-fraud' : 'result-safe'}`} style={{ width: '100%' }}>
                    <div className="result-icon">{result ? '🚨' : '✅'}</div>
                    <div className="result-text">{result ? 'Fraud Detected!' : 'Legitimate Transaction'}</div>
                    {result && fraudReason && (
                      <div style={{ marginTop: '1rem', padding: '0.75rem', backgroundColor: 'rgba(239, 68, 68, 0.2)', borderRadius: '8px', border: '1px solid rgba(239, 68, 68, 0.4)' }}>
                        <span style={{ fontWeight: 'bold', color: '#fca5a5' }}>Reason:</span> 
                        <span style={{ color: 'white', marginLeft: '0.5rem', fontSize: '0.9rem' }}>{fraudReason}</span>
                      </div>
                    )}
                    <p style={{ marginTop: '0.5rem', fontSize: '0.9rem', opacity: 0.8 }}>
                      {result ? 'This transaction exhibits patterns consistent with fraudulent activity.' : 'This transaction appears normal and safe to process.'}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'history' && (
          <div className="glass-panel card">
            <h3 className="card-title">My Tested Transactions</h3>
            {historyLoading ? (
              <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>Loading history...</div>
            ) : historyLogs.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                No transactions tested yet. Go to Simulator to test one!
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="history-table">
                  <thead>
                    <tr>
                      <th>Date & Time</th>
                      <th>Type</th>
                      <th>Amount</th>
                      <th>Origin Balance (Old ➞ New)</th>
                      <th>Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyLogs.map((log) => (
                      <tr key={log.id}>
                        <td>{new Date(log.timestamp + 'Z').toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}</td>
                        <td>{log.type}</td>
                        <td>₹{log.amount.toFixed(2)}</td>
                        <td>₹{log.oldbalanceOrg.toFixed(2)} &rarr; ₹{log.newbalanceOrig.toFixed(2)}</td>
                        <td>
                          {log.is_fraud ? (
                            <span className="badge badge-fraud">Fraud</span>
                          ) : (
                            <span className="badge badge-legit">Safe</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === 'analytics' && (
          <div>
            {metricsLoading || !metrics ? (
              <div style={{ textAlign: 'center', padding: '4rem', color: 'var(--text-muted)' }}>Loading AI metrics...</div>
            ) : (
              <>
                <div className="analytics-grid">
                  <div className="glass-panel card">
                    <h3 className="card-title">Feature Importance</h3>
                    <div className="chart-wrapper">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={metrics.feature_importance.sort((a, b) => b.value - a.value)} margin={{ top: 20, right: 30, left: 20, bottom: 40 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#ffffff1a" />
                          <XAxis dataKey="name" stroke="#94a3b8" angle={-45} textAnchor="end" height={60} />
                          <YAxis stroke="#94a3b8" />
                          <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155' }} />
                          <Bar dataKey="value" fill="#818cf8" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="glass-panel card">
                    <h3 className="card-title">Fraud Distribution</h3>
                    <div className="chart-wrapper">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={[
                              { name: 'Legitimate', value: metrics.distribution.legitimate },
                              { name: 'Fraud', value: metrics.distribution.fraud }
                            ]}
                            cx="50%" cy="50%" innerRadius={60} outerRadius={90}
                            fill="#8884d8" paddingAngle={5} dataKey="value"
                            label={({ percent }) => `${(percent * 100).toFixed(1)}%`}
                          >
                            <Cell key="cell-0" fill={COLORS[0]} />
                            <Cell key="cell-1" fill={COLORS[1]} />
                          </Pie>
                          <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155' }} />
                          <Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>

                <div className="analytics-bottom-row">
                  <div className="glass-panel card">
                    <h3 className="card-title">Confusion Matrix</h3>
                    <div style={{ display: 'flex', height: '100%', alignItems: 'center' }}>
                      <div className="cm-grid">
                        <div></div>
                        <div className="cm-header">Pred. Legit</div>
                        <div className="cm-header">Pred. Fraud</div>

                        <div className="cm-header" style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>Actual Legit</div>
                        <div className="cm-cell" style={{ borderColor: 'rgba(16, 185, 129, 0.4)' }}>
                          <span className="cm-value">{metrics.confusion_matrix.tn}</span>
                          <span className="cm-label">True Negatives</span>
                        </div>
                        <div className="cm-cell" style={{ borderColor: 'rgba(239, 68, 68, 0.4)' }}>
                          <span className="cm-value">{metrics.confusion_matrix.fp}</span>
                          <span className="cm-label">False Positives</span>
                        </div>

                        <div className="cm-header" style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>Actual Fraud</div>
                        <div className="cm-cell" style={{ borderColor: 'rgba(239, 68, 68, 0.4)' }}>
                          <span className="cm-value">{metrics.confusion_matrix.fn}</span>
                          <span className="cm-label">False Negatives</span>
                        </div>
                        <div className="cm-cell" style={{ borderColor: 'rgba(16, 185, 129, 0.4)' }}>
                          <span className="cm-value">{metrics.confusion_matrix.tp}</span>
                          <span className="cm-label">True Positives</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="glass-panel card">
                    <h3 className="card-title">Classification Report</h3>
                    <table className="report-table">
                      <thead>
                        <tr>
                          <th>Metric</th>
                          <th>Score</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td><strong>Overall Accuracy</strong></td>
                          <td>{(metrics.report.accuracy * 100).toFixed(2)}%</td>
                        </tr>
                        <tr>
                          <td><strong>Model Precision</strong></td>
                          <td>{(metrics.scores.precision * 100).toFixed(2)}%</td>
                        </tr>
                        <tr>
                          <td><strong>Model Recall</strong></td>
                          <td>{(metrics.scores.recall * 100).toFixed(2)}%</td>
                        </tr>
                        <tr>
                          <td><strong>F1-Score (Legitimate)</strong></td>
                          <td>{(metrics.report.legit_f1 * 100).toFixed(2)}%</td>
                        </tr>
                        <tr>
                          <td><strong>F1-Score (Fraud)</strong></td>
                          <td>{(metrics.report.fraud_f1 * 100).toFixed(2)}%</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === 'batch' && (
          <div className="glass-panel card">
            <h3 className="card-title"><UploadCloud size={20} /> Batch CSV Processing</h3>
            {!batchResult && (
              <form onSubmit={handleBatchSubmit} style={{ textAlign: 'center', padding: '2rem 1rem' }}>
                <div style={{ marginBottom: '1rem' }}>
                  <label className="form-label" style={{ display: 'block', marginBottom: '1rem' }}>Upload a transaction CSV file for full analysis</label>
                  <input type="file" accept=".csv" onChange={handleBatchFileChange} className="form-input" style={{ maxWidth: '400px', margin: '0 auto' }} required />
                </div>
                <button type="submit" className="btn-primary" disabled={batchLoading || !batchFile} style={{ maxWidth: '250px', margin: '0 auto' }}>
                  {batchLoading ? 'Processing Data...' : 'Upload & Analyze'}
                </button>
              </form>
            )}

            {batchResult && (
              <div>
                <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', marginBottom: '2rem', flexWrap: 'wrap' }}>
                  <div className="glass-panel" style={{ flex: '1', minWidth: '200px', textAlign: 'center', backgroundColor: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
                    <h4 style={{ margin: '0.5rem 0', color: '#10b981' }}>Legitimate</h4>
                    <p style={{ fontSize: '2rem', fontWeight: 'bold', margin: 0 }}>{batchResult.metrics.legitimate}</p>
                  </div>
                  <div className="glass-panel" style={{ flex: '1', minWidth: '200px', textAlign: 'center', backgroundColor: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)' }}>
                    <h4 style={{ margin: '0.5rem 0', color: '#ef4444' }}>Fraud Detected</h4>
                    <p style={{ fontSize: '2rem', fontWeight: 'bold', margin: 0 }}>{batchResult.metrics.fraud}</p>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', marginBottom: '2rem' }}>
                  <a href={getDownloadFullUrl(batchResult.report_id)} className="btn-primary" style={{ display: 'flex', alignItems: 'center', textDecoration: 'none' }}>
                    <FileText size={18} style={{ marginRight: '8px' }} /> Print Whole Report
                  </a>
                  <a href={getDownloadFraudUrl(batchResult.report_id)} className="btn-primary" style={{ display: 'flex', alignItems: 'center', backgroundColor: '#ef4444', textDecoration: 'none' }}>
                    <Download size={18} style={{ marginRight: '8px' }} /> Print Fraud File
                  </a>
                  <button onClick={() => setBatchResult(null)} className="btn-primary" style={{ backgroundColor: 'var(--border)' }}>
                    Upload Another File
                  </button>
                </div>

                <h3 className="card-title">Detected Fraud Transactions (Preview)</h3>
                {batchResult.top_frauds.length === 0 ? (
                  <p style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No fraudulent transactions detected in this file.</p>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table className="history-table">
                      <thead>
                        <tr>
                          <th>Amount</th>
                          <th>Old Balance Org</th>
                          <th>New Balance Orig</th>
                          <th>Old Balance Dest</th>
                          <th>New Balance Dest</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {batchResult.top_frauds.map((t, idx) => (
                          <tr key={idx}>
                            <td>₹{t.amount.toFixed(2)}</td>
                            <td>₹{t.oldbalanceOrg.toFixed(2)}</td>
                            <td>₹{t.newbalanceOrig.toFixed(2)}</td>
                            <td>₹{t.oldbalanceDest.toFixed(2)}</td>
                            <td>₹{t.newbalanceDest.toFixed(2)}</td>
                            <td><span className="badge badge-fraud">Fraud</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
