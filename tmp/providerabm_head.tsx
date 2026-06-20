import React, { useEffect, useState, useCallback } from 'react';
import { api } from '../services/api';
import { 
    Trash2, Edit, Plus, X, Search, Upload, Eye, Truck, 
    Phone, Mail, MapPin, ChevronLeft, ChevronRight, Filter, 
    Download, Globe, CreditCard, Users, FileText, CheckCircle2,
    AlertCircle, Building2, MoreHorizontal, LayoutGrid,
    ExternalLink, Briefcase, Calendar, ShieldCheck
} from 'lucide-react';

interface Contacto {
    name: string;
    phone: string;
    email: string;
    notes: string;
}

interface Proveedor {
    id?: number;
    taxid?: string;
    name: string;
    legalname?: string;
    ivacondition?: string;
    grossincome?: string;
    address?: string;
    addressstreet?: string;
    addressnumber?: string;
    addressfloor?: string;
    addressdept?: string;
    addresscity?: string;
    addresspostalcode?: string;
    addressprovince?: string;
    addresscountry?: string;
    phone?: string;
    mobile?: string;
    fax?: string;
    email?: string;
    website?: string;
    classification?: string;
    paymentcondition?: string;
    pricelist?: string;
    logo?: string;
    anniversarydate?: string;
    observations?: string;
    active?: boolean;
    contacts?: Contacto[];
}

const ProviderABM = () => {
    const [providers, setProviders] = useState<Proveedor[]>([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [editingProvider, setEditingProvider] = useState<Proveedor | null>(null);
    const [previewProvider, setPreviewProvider] = useState<Proveedor | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [expandedCardId, setExpandedCardId] = useState<number | null>(null);
    const [activeTab, setActiveTab] = useState<'generales' | 'fiscales' | 'contactos'>('generales');
    
    // Pagination State
    const [pagination, setPagination] = useState({
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 1
    });

    const [clasificaciones, setClasificaciones] = useState<any[]>([]);
    const [condicionesPago, setCondicionesPago] = useState<any[]>([]);
    const [listasPrecios, setListasPrecios] = useState<any[]>([]);
    const [condicionesIVA, setCondicionesIVA] = useState<any[]>([]);

    const initialFormState: Proveedor = {
        taxid: '',
        name: '',
        legalname: '',
        ivacondition: '',
        grossincome: '',
        addressstreet: '',
        addressnumber: '',
        addressfloor: '',
        addressdept: '',
        addresscity: '',
        addresspostalcode: '',
        addressprovince: '',
        addresscountry: 'Argentina',
        phone: '',
        mobile: '',
        fax: '',
        email: '',
        website: '',
        classification: '',
        paymentcondition: '',
        pricelist: '',
        logo: '',
        anniversarydate: '',
        observations: '',
        contacts: []
    };

    const [formData, setFormData] = useState<Proveedor>(initialFormState);
