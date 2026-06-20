import React, { useState, useEffect } from 'react';
import { getCampaigns, getAccounts, deleteCampaign, deleteAccount } from '../../services/socialApi';
import DesignerWizard from './DesignerWizard';
import MetaLinkModal from './MetaLinkModal';
import SocialTutorialModal from './SocialTutorialModal';
import { Plus, Facebook, Instagram, Anchor, Activity, Clock, Trash, Calendar, Layers } from 'lucide-react';

const SocialDashboard: React.FC = () => {
    const [campaigns, setCampaigns] = useState<any[]>([]);
    const [accounts, setAccounts] = useState<any[]>([]);
    const [showDesigner, setShowDesigner] = useState(false);
    const [showMetaLink, setShowMetaLink] = useState(false);
    const [showTutorial, setShowTutorial] = useState(false);
    const [expandedCampaignId, setExpandedCampaignId] = useState<string | null>(null);
    const [selectedCampaign, setSelectedCampaign] = useState<any>(null);

    const loadData = async () => {
        try {
            const [camps, accs] = await Promise.all([getCampaigns(), getAccounts()]);
            setCampaigns(camps);
            setAccounts(accs);
        } catch (e) {
            console.error('Error loading social data', e);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    const handleDeleteCampaign = async (id: string) => {
        if (!window.confirm('¿Estás seguro de eliminar esta campaña?')) return;
        try {
            await deleteCampaign(id);
            loadData();
        } catch (e) {
            alert('Error al eliminar');
        }
    };

    const handleDeleteAccount = async (id: string) => {
        if (!window.confirm('¿Desvincular esta cuenta permanentemente?')) return;
        try {
            await deleteAccount(id);
            loadData();
        } catch (e) {
            alert('Error al desvincular cuenta');
        }
    };

    if (showDesigner) {
        return <DesignerWizard onClose={() => { setShowDesigner(false); setSelectedCampaign(null); loadData(); }} accounts={accounts} initialData={selectedCampaign} />;
    }

    return (
        <div className="p-4 max-w-7xl mx-auto space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-4 rounded-lg border border-slate-200">
                <div>
                    <h1 className="text-base font-bold text-slate-800 flex items-center gap-2">
                        <Activity size={18} className="text-blue-600" /> Social Commerce
                    </h1>
                    <p className="text-[11px] text-slate-400 mt-0.5">Redes sociales integradas con stock en vivo</p>
                </div>
                <div className="flex items-center gap-2">
                    <button 
                        onClick={() => setShowTutorial(true)}
                        className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-lg text-[10px] font-semibold transition"
                    >
                         Tutorial
                    </button>
                    <button 
                        onClick={() => setShowMetaLink(true)}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[10px] font-semibold transition flex items-center gap-1"
                    >
                        <Facebook size={12} /> Conectar Meta
                    </button>
                    <button 
                        onClick={() => { setSelectedCampaign(null); setShowDesigner(true); }}
                        className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-[10px] font-semibold transition flex items-center gap-1"
                    >
                        <Plus size={12} /> Nueva Campaña
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="bg-white p-4 rounded-lg border border-slate-200 flex items-center gap-3">
                    <div className="h-10 w-10 bg-blue-50 text-blue-600 rounded-lg flex items-center justify-center shrink-0">
                        <Activity size={18} />
                    </div>
                    <div>
                        <p className="text-lg font-bold text-slate-800">{campaigns.length}</p>
                        <p className="text-[11px] text-slate-500">Campañas Activas</p>
                    </div>
                </div>
                <div className="bg-white p-4 rounded-lg border border-slate-200 flex items-center gap-3">
                    <div className="h-10 w-10 bg-purple-50 text-purple-600 rounded-lg flex items-center justify-center shrink-0">
                        <Instagram size={18} />
                    </div>
                    <div>
                        <p className="text-lg font-bold text-slate-800">{accounts.length}</p>
                        <p className="text-[11px] text-slate-500">Cuentas Vinculadas</p>
                    </div>
                </div>
                <div className="bg-white p-4 rounded-lg border border-slate-200 flex items-center gap-3">
                    <div className="h-10 w-10 bg-emerald-50 text-emerald-600 rounded-lg flex items-center justify-center shrink-0">
                        <Anchor size={18} />
                    </div>
                    <div>
                        <p className="text-lg font-bold text-slate-800">100%</p>
                        <p className="text-[11px] text-slate-500">Stock Sincronizado</p>
                    </div>
                </div>
            </div>

            {/* Campañas */}
            <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
                <div className="p-4 border-b border-slate-100">
                    <h2 className="text-sm font-bold text-slate-800">Campañas Recientes</h2>
                </div>
                <table className="w-full text-left border-collapse">
                    <thead>
                        <tr className="bg-slate-50 text-slate-500 text-[9px] uppercase tracking-wider">
                            <th className="px-4 py-2.5 font-semibold">Campaña</th>
                            <th className="px-3 py-2.5 font-semibold">Estado</th>
                            <th className="px-3 py-2.5 font-semibold">Ventas / Cupo</th>
                            <th className="px-3 py-2.5 font-semibold">Url</th>
                            <th className="px-3 py-2.5 font-semibold">Caduca</th>
                            <th className="px-3 py-2.5 font-semibold" />
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                        {campaigns.length > 0 ? campaigns.map(c => (
                            <React.Fragment key={c.id}>
                                <tr className="hover:bg-slate-50">
                                <td className="px-4 py-3 font-medium text-slate-800">
                                    <div className="flex items-center gap-2.5">
                                        <div className="h-8 w-8 bg-slate-100 rounded bg-cover bg-center shrink-0" style={{ backgroundImage: `url(${c.content_url})` }} />
                                        {c.campaign_name}
                                    </div>
                                </td>
                                <td className="px-3 py-3">
                                    {c.expires_at && new Date(c.expires_at) < new Date() ? (
                                        <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-red-100 text-red-700">EXPIRADO</span>
                                    ) : (
                                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-semibold ${c.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                                            {c.status.toUpperCase()}
                                        </span>
                                    )}
                                </td>
                                <td className="px-3 py-3">
                                    {(() => {
                                        const totalQuota = c.items?.reduce((sum: number, i: any) => sum + Number(i.allocated_quota || 0), 0) || 0;
                                        const totalSold = c.items?.reduce((sum: number, i: any) => sum + Number(i.sold_quantity || 0), 0) || 0;
                                        const percent = totalQuota > 0 ? (totalSold / totalQuota) * 100 : 0;
                                        return (
                                            <div onClick={() => setExpandedCampaignId(expandedCampaignId === c.id ? null : c.id)} className="cursor-pointer w-28">
                                                <div className="flex justify-between text-[8px] font-semibold mb-0.5">
                                                    <span className={percent >= 100 ? 'text-red-600' : 'text-slate-500'}>{totalSold}/{totalQuota}</span>
                                                    <span className="text-blue-600">{Math.round(percent)}%</span>
                                                </div>
                                                <div className="h-1 w-full bg-slate-100 rounded-full overflow-hidden">
                                                    <div className={`h-full ${percent >= 100 ? 'bg-red-500' : 'bg-blue-600'}`} style={{ width: `${Math.min(100, percent)}%` }} />
                                                </div>
                                            </div>
                                        );
                                    })()}
                                </td>
                                <td className="px-3 py-3">
                                    <a href={c.checkout_url} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline text-[10px] flex items-center gap-1">
                                        Checkout <Anchor size={10}/>
                                    </a>
                                </td>
                                <td className="px-3 py-3 text-slate-400 text-[10px]">
                                    {c.expires_at ? new Date(c.expires_at).toLocaleDateString('es-AR') : '—'}
                                </td>
                                <td className="px-3 py-3 text-right">
                                    <div className="flex justify-end gap-1">
                                        <button onClick={() => { setSelectedCampaign(c); setShowDesigner(true); }} className="text-slate-300 hover:text-blue-500 p-1"><Layers size={14} /></button>
                                        <button onClick={() => handleDeleteCampaign(c.id)} className="text-slate-300 hover:text-red-500 p-1"><Trash size={14} /></button>
                                    </div>
                                </td>
                            </tr>
                            {expandedCampaignId === c.id && (
                                <tr className="bg-slate-50">
                                    <td colSpan={6} className="px-4 py-3">
                                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                            {c.items?.map((item: any) => {
                                                const itemPercent = (item.sold_quantity / item.allocated_quota) * 100;
                                                return (
                                                    <div key={item.id} className="bg-white p-2.5 rounded-lg border border-slate-200">
                                                        <p className="text-[9px] font-semibold text-slate-400 uppercase truncate">{item.name}</p>
                                                        <div className="flex justify-between items-end mt-0.5">
                                                            <span className="text-xs font-bold text-slate-700">{item.sold_quantity} / {item.allocated_quota}</span>
                                                            <span className={`text-[9px] font-semibold ${itemPercent >= 100 ? 'text-red-600' : 'text-blue-600'}`}>{Math.round(itemPercent)}%</span>
                                                        </div>
                                                        <div className="h-1 w-full bg-slate-100 rounded-full mt-1.5 overflow-hidden">
                                                            <div className={`h-full ${itemPercent >= 100 ? 'bg-red-500' : 'bg-blue-500'}`} style={{ width: `${Math.min(100, itemPercent)}%` }} />
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </React.Fragment>
                    )) : (
                            <tr>
                                <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                                    <div className="flex flex-col items-center">
                                        <Clock size={28} className="text-slate-300 mb-2" />
                                        <p className="text-xs">No hay campañas configuradas.</p>
                                    </div>
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {/* Cuentas Vinculadas */}
            <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
                <div className="p-4 border-b border-slate-100">
                    <h2 className="text-sm font-bold text-slate-800">Cuentas Meta Vinculadas</h2>
                </div>
                <table className="w-full text-left border-collapse">
                    <thead>
                        <tr className="bg-slate-50 text-slate-500 text-[9px] uppercase tracking-wider">
                            <th className="px-4 py-2.5 font-semibold">Plataforma</th>
                            <th className="px-3 py-2.5 font-semibold">ID</th>
                            <th className="px-3 py-2.5 font-semibold">Tipo</th>
                            <th className="px-3 py-2.5 font-semibold">Estado</th>
                            <th className="px-3 py-2.5 font-semibold" />
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                        {accounts.length > 0 ? accounts.map(a => (
                            <tr key={a.id} className="hover:bg-slate-50">
                                <td className="px-4 py-3 text-slate-800">
                                    <div className="flex items-center gap-2">
                                        {a.account_image_url ? (
                                            <img src={a.account_image_url} className="w-6 h-6 rounded-full border" />
                                        ) : (
                                            a.platform === 'facebook' ? <Facebook size={16} className="text-blue-600" /> : <Instagram size={16} className="text-pink-600" />
                                        )}
                                        <div>
                                            <span className="font-semibold text-xs">{a.account_name || 'Vinculada'}</span>
                                            <span className="text-[9px] text-slate-400 ml-1 capitalize">({a.platform})</span>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-3 py-3 text-slate-600">{a.page_id}</td>
                                <td className="px-3 py-3 text-slate-400 uppercase text-[9px]">{a.account_type}</td>
                                <td className="px-3 py-3"><span className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-green-100 text-green-700">ACTIVA</span></td>
                                <td className="px-3 py-3 text-right">
                                    <button onClick={() => handleDeleteAccount(a.id)} className="text-slate-300 hover:text-red-500 p-1"><Trash size={14} /></button>
                                </td>
                            </tr>
                        )) : (
                            <tr>
                                <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                                    <p className="text-xs">No hay cuentas vinculadas.</p>
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {showMetaLink && <MetaLinkModal onClose={() => { setShowMetaLink(false); loadData(); }} />}
            {showTutorial && <SocialTutorialModal onClose={() => setShowTutorial(false)} />}
        </div>
    );
};

export default SocialDashboard;
