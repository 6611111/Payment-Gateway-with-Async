import { useState, useEffect } from 'react';
import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

function App() {
    const [view, setView] = useState<'transactions' | 'webhooks'>('transactions');

    return (
        <div className="min-h-screen bg-gray-50 flex flex-col">
            <nav className="bg-white shadow">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="flex justify-between h-16">
                        <div className="flex">
                            <div className="flex-shrink-0 flex items-center">
                                <span className="font-bold text-xl text-indigo-600">Partnr Gateway</span>
                            </div>
                            <div className="hidden sm:ml-6 sm:flex sm:space-x-8">
                                <button
                                    onClick={() => setView('transactions')}
                                    className={`${view === 'transactions'
                                        ? 'border-indigo-500 text-gray-900'
                                        : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
                                        } inline-flex items-center px-1 pt-1 border-b-2 text-sm font-medium`}
                                >
                                    Transactions
                                </button>
                                <button
                                    onClick={() => setView('webhooks')}
                                    className={`${view === 'webhooks'
                                        ? 'border-indigo-500 text-gray-900'
                                        : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
                                        } inline-flex items-center px-1 pt-1 border-b-2 text-sm font-medium`}
                                >
                                    Webhooks
                                </button>
                            </div>
                        </div>
                    </div>
                </div >
            </nav >

            <div className="py-10">
                <header>
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                        <h1 className="text-3xl font-bold leading-tight text-gray-900">
                            {view === 'transactions' ? 'Transactions' : 'Webhook Configuration'}
                        </h1>
                    </div>
                </header>
                <main>
                    <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 mt-8">
                        {view === 'transactions' ? <TransactionList /> : <WebhookManager />}
                    </div>
                </main>
            </div>
        </div >
    );
}

function TransactionList() {
    const [transactions, setTransactions] = useState<any[]>([]);

    useEffect(() => {
        const fetchTx = async () => {
            try {
                const res = await axios.get(`${API_URL}/api/payments`);
                setTransactions(res.data);
            } catch (e) {
                console.error(e);
            }
        };
        fetchTx();
        const interval = setInterval(fetchTx, 3000); // Poll for updates
        return () => clearInterval(interval);
    }, []);

    return (
        <div className="flex flex-col">
            <div className="-my-2 overflow-x-auto sm:-mx-6 lg:-mx-8">
                <div className="py-2 align-middle inline-block min-w-full sm:px-6 lg:px-8">
                    <div className="shadow overflow-hidden border-b border-gray-200 sm:rounded-lg">
                        <table className="min-w-full divide-y divide-gray-200">
                            <thead className="bg-gray-50">
                                <tr>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Payment ID</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Order ID</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Amount</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Currency</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Created At</th>
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                                {transactions.map((tx) => (
                                    <tr key={tx.payment_id} data-test-id="transaction-row">
                                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{tx.payment_id}</td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{tx.order_id}</td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{tx.amount}</td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{tx.currency}</td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${tx.status === 'success' ? 'bg-green-100 text-green-800' :
                                                tx.status === 'failed' ? 'bg-red-100 text-red-800' :
                                                    'bg-yellow-100 text-yellow-800'
                                                }`}>
                                                {tx.status}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                            {new Date(tx.created_at).toLocaleString()}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div >
    );
}

function WebhookManager() {
    const [logs, setLogs] = useState<any[]>([]);

    useEffect(() => {
        const fetchLogs = async () => {
            try {
                const res = await axios.get(`${API_URL}/api/webhooks/logs`);
                setLogs(res.data);
            } catch (e) {
                console.error(e);
            }
        };
        fetchLogs();
        const interval = setInterval(fetchLogs, 5000);
        return () => clearInterval(interval);
    }, []);

    return (
        <div className="space-y-8">
            <div className="bg-white shadow sm:rounded-lg overflow-hidden">
                <div className="px-4 py-5 sm:px-6">
                    <h3 className="text-lg leading-6 font-medium text-gray-900">Webhook Logs</h3>
                    <p className="mt-1 max-w-2xl text-sm text-gray-500">
                        Webhooks are sent to the <code>callback_url</code> provided in the payment request.
                    </p>
                </div>
                <ul className="divide-y divide-gray-200">
                    {logs.map(log => (
                        <li key={log.id} className="p-4">
                            <div className="flex space-x-3">
                                <div className="flex-1 space-y-1">
                                    <div className="flex items-center justify-between">
                                        <h3 className="text-sm font-medium">Tx: {log.payment_id}</h3>
                                        <p className="text-sm text-gray-500">{new Date(log.created_at).toLocaleString()}</p>
                                    </div>
                                    <p className="text-sm text-gray-500">Status: {log.status_code}</p>
                                    <p className="text-xs text-gray-400 truncate">{log.url}</p>
                                </div>
                            </div>
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    );
}

export default App;
