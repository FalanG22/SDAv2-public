--
-- PostgreSQL database dump
--

\restrict obeLUEQXN7uG8YKtgPNS7maQwmxvkX3OqXJUwthzShRpbr0EG1EF6KFLqzopWr7

-- Dumped from database version 18.2
-- Dumped by pg_dump version 18.2

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: fn_updatestock_onsale(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_updatestock_onsale() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_DocType VARCHAR(20);
    v_Status VARCHAR(20);
BEGIN
    SELECT DocType, Status INTO v_DocType, v_Status FROM Sales WHERE ID = NEW.SaleID;
    IF v_Status = 'Completed' THEN
        IF v_DocType IN ('Invoice', 'Electronic', 'Receipt') THEN
            UPDATE Variants SET StockQuantity = StockQuantity - NEW.Quantity 
            WHERE ID = NEW.VariantID AND empresa_id = NEW.empresa_id;
        ELSIF v_DocType = 'CreditNote' THEN
            UPDATE Variants SET StockQuantity = StockQuantity + NEW.Quantity 
            WHERE ID = NEW.VariantID AND empresa_id = NEW.empresa_id;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION public.fn_updatestock_onsale() OWNER TO postgres;

--
-- Name: fn_updatestock_onshipment(); Type: FUNCTION; Schema: public; Owner: lsplacona
--

CREATE FUNCTION public.fn_updatestock_onshipment() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    -- Solo si el remito pasa a CONFIRMADO (antes estaba en BORRADOR o es nuevo y confirmado)
    IF NEW.Status = 'Confirmed' AND (OLD.Status = 'Draft' OR OLD.Status IS NULL) THEN
        UPDATE Variants V
        SET StockQuantity = V.StockQuantity + item.Quantity
        FROM InboundShipmentItems item
        WHERE item.ShipmentID = NEW.ID 
          AND V.ID = item.VariantID 
          AND V.empresa_id = NEW.empresa_id;
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION public.fn_updatestock_onshipment() OWNER TO lsplacona;

--
-- Name: get_warehouse_for_product(integer, character varying); Type: FUNCTION; Schema: public; Owner: lsplacona
--

CREATE FUNCTION public.get_warehouse_for_product(p_empresa_id integer, p_product_type character varying) RETURNS integer
    LANGUAGE plpgsql
    AS $$
            DECLARE
                v_wh_id INT;
            BEGIN
                IF p_product_type = 'MATERIA_PRIMA' THEN
                    SELECT id INTO v_wh_id FROM warehouses WHERE empresa_id = p_empresa_id AND type = 'MP' LIMIT 1;
                ELSIF p_product_type = 'SEMIELABORADO' THEN
                    SELECT id INTO v_wh_id FROM warehouses WHERE empresa_id = p_empresa_id AND type IN ('SE', 'MP') ORDER BY type DESC LIMIT 1;
                ELSE -- REVENTA o PT
                    SELECT id INTO v_wh_id FROM warehouses WHERE empresa_id = p_empresa_id AND type = 'PT' LIMIT 1;
                END IF;
                
                -- Fallback
                IF v_wh_id IS NULL THEN
                    SELECT id INTO v_wh_id FROM warehouses WHERE empresa_id = p_empresa_id ORDER BY is_default DESC LIMIT 1;
                END IF;
                
                RETURN v_wh_id;
            END;
            $$;


ALTER FUNCTION public.get_warehouse_for_product(p_empresa_id integer, p_product_type character varying) OWNER TO lsplacona;

--
-- Name: move_stock(integer, integer, integer, numeric, integer, integer, integer, character varying, character varying); Type: FUNCTION; Schema: public; Owner: lsplacona
--

CREATE FUNCTION public.move_stock(p_empresa_id integer, p_variant_id integer, p_input_id integer, p_qty numeric, p_source_wh integer, p_target_wh integer, p_user_id integer, p_reason character varying, p_document character varying) RETURNS void
    LANGUAGE plpgsql
    AS $$
            BEGIN
                -- Si hay source, restar
                IF p_source_wh IS NOT NULL THEN
                    UPDATE stock_by_warehouse 
                    SET quantity = quantity - p_qty, updated_at = NOW()
                    WHERE empresa_id = p_empresa_id AND warehouse_id = p_source_wh 
                      AND (variant_id = p_variant_id OR (variant_id IS NULL AND p_variant_id IS NULL))
                      AND (input_id = p_input_id OR (input_id IS NULL AND p_input_id IS NULL));
                END IF;

                -- Si hay target, sumar
                IF p_target_wh IS NOT NULL THEN
                    INSERT INTO stock_by_warehouse (empresa_id, warehouse_id, variant_id, input_id, quantity)
                    VALUES (p_empresa_id, p_target_wh, p_variant_id, p_input_id, p_qty)
                    ON CONFLICT (empresa_id, warehouse_id, variant_id, input_id)
                    DO UPDATE SET quantity = stock_by_warehouse.quantity + EXCLUDED.quantity, updated_at = NOW();
                END IF;

                -- Registrar movimiento
                -- AquÃ podrÃa ir un INSERT INTO inventory_movements si se crea
            END;
            $$;


ALTER FUNCTION public.move_stock(p_empresa_id integer, p_variant_id integer, p_input_id integer, p_qty numeric, p_source_wh integer, p_target_wh integer, p_user_id integer, p_reason character varying, p_document character varying) OWNER TO lsplacona;

--
-- Name: sync_stock_totals(); Type: FUNCTION; Schema: public; Owner: lsplacona
--

CREATE FUNCTION public.sync_stock_totals() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
            BEGIN
                IF TG_OP = 'INSERT' OR TG_OP = 'UPDATE' THEN
                    IF NEW.variant_id IS NOT NULL THEN
                        UPDATE variants 
                        SET stockquantity = (SELECT COALESCE(SUM(quantity), 0) FROM stock_by_warehouse WHERE variant_id = NEW.variant_id)
                        WHERE id = NEW.variant_id;
                    END IF;
                    IF NEW.input_id IS NOT NULL THEN
                        UPDATE inputs 
                        SET stockquantity = (SELECT COALESCE(SUM(quantity), 0) FROM stock_by_warehouse WHERE input_id = NEW.input_id)
                        WHERE id = NEW.input_id;
                    END IF;
                    RETURN NEW;
                ELSIF TG_OP = 'DELETE' THEN
                    IF OLD.variant_id IS NOT NULL THEN
                        UPDATE variants 
                        SET stockquantity = (SELECT COALESCE(SUM(quantity), 0) FROM stock_by_warehouse WHERE variant_id = OLD.variant_id)
                        WHERE id = OLD.variant_id;
                    END IF;
                    IF OLD.input_id IS NOT NULL THEN
                        UPDATE inputs 
                        SET stockquantity = (SELECT COALESCE(SUM(quantity), 0) FROM stock_by_warehouse WHERE input_id = OLD.input_id)
                        WHERE id = OLD.input_id;
                    END IF;
                    RETURN OLD;
                END IF;
            END;
            $$;


ALTER FUNCTION public.sync_stock_totals() OWNER TO lsplacona;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: afip_config; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.afip_config (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    cuit character varying(20) NOT NULL,
    cert text NOT NULL,
    key text NOT NULL,
    environment character varying(20) DEFAULT 'development'::character varying,
    pto_vta integer DEFAULT 1,
    is_active boolean DEFAULT true,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.afip_config OWNER TO lsplacona;

--
-- Name: afip_config_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.afip_config_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.afip_config_id_seq OWNER TO lsplacona;

--
-- Name: afip_config_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.afip_config_id_seq OWNED BY public.afip_config.id;


--
-- Name: approval_requests; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.approval_requests (
    id integer NOT NULL,
    empresa_id integer,
    request_id integer,
    approver_id integer,
    status character varying(20) DEFAULT 'pendiente'::character varying,
    comments text,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now()
);


ALTER TABLE public.approval_requests OWNER TO lsplacona;

--
-- Name: approval_requests_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.approval_requests_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.approval_requests_id_seq OWNER TO lsplacona;

--
-- Name: approval_requests_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.approval_requests_id_seq OWNED BY public.approval_requests.id;


--
-- Name: articles; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.articles (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    sku character varying(50) NOT NULL,
    name character varying(200) NOT NULL,
    description text,
    brandid integer,
    familyid integer,
    subfamilyid integer,
    providerid integer,
    unidadmedidaid integer,
    temporadaid integer,
    anio integer,
    materialid integer,
    lineaid integer,
    grupoid integer,
    categoryid integer,
    clasificacionid integer,
    tipoid integer,
    sizegridid integer,
    paletaid integer,
    comportamiento character varying(20) DEFAULT 'Matrical'::character varying,
    restringirdevolucion boolean DEFAULT false,
    ivaventasid integer,
    ivacomprasid integer,
    impuestointerno numeric(18,2) DEFAULT 0,
    codigoarba character varying(100),
    nocomercializabledesde date,
    imprimedespacho boolean DEFAULT false,
    observaciones text,
    isstockable boolean DEFAULT true,
    isservice boolean DEFAULT false,
    iscombo boolean DEFAULT false,
    imageurl text,
    createdat timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    type character varying(50) DEFAULT 'PT'::character varying,
    production_cost numeric(15,2) DEFAULT 0,
    last_real_cost numeric(15,2) DEFAULT 0,
    markup numeric(15,2) DEFAULT 0,
    last_buy_cost numeric(15,2) DEFAULT 0,
    is_internal boolean DEFAULT false,
    pricing_base character varying(20) DEFAULT 'reposicion'::character varying,
    cost_base text DEFAULT 'Reposicion'::text,
    landed_cost_coefficient numeric(10,4) DEFAULT 1.0,
    is_ecommerce boolean DEFAULT false,
    CONSTRAINT articles_comportamiento_check CHECK (((comportamiento)::text = ANY ((ARRAY['Matrical'::character varying, 'Unico'::character varying, 'Servicio'::character varying])::text[])))
);


ALTER TABLE public.articles OWNER TO lsplacona;

--
-- Name: articles_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.articles_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.articles_id_seq OWNER TO lsplacona;

--
-- Name: articles_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.articles_id_seq OWNED BY public.articles.id;


--
-- Name: cajas; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.cajas (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    nombre character varying(100) NOT NULL,
    tipo character varying(50) DEFAULT 'EFECTIVO'::character varying,
    saldo_actual numeric(12,2) DEFAULT 0,
    is_active boolean DEFAULT true,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    pointsofsale_id integer,
    mp_store_id character varying(50),
    mp_pos_id character varying(50)
);


ALTER TABLE public.cajas OWNER TO postgres;

--
-- Name: cajas_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.cajas_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.cajas_id_seq OWNER TO postgres;

--
-- Name: cajas_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.cajas_id_seq OWNED BY public.cajas.id;


--
-- Name: centros_costo; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.centros_costo (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    nombre character varying(100) NOT NULL,
    tipo character varying(50) NOT NULL,
    is_active boolean DEFAULT true,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.centros_costo OWNER TO postgres;

--
-- Name: centros_costo_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.centros_costo_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.centros_costo_id_seq OWNER TO postgres;

--
-- Name: centros_costo_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.centros_costo_id_seq OWNED BY public.centros_costo.id;


--
-- Name: colors; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.colors (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    paletaid integer,
    code character varying(10) NOT NULL,
    name character varying(50) NOT NULL,
    hexvalue character varying(7)
);


ALTER TABLE public.colors OWNER TO lsplacona;

--
-- Name: colors_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.colors_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.colors_id_seq OWNER TO lsplacona;

--
-- Name: colors_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.colors_id_seq OWNED BY public.colors.id;


--
-- Name: company_settings; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.company_settings (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    clave text NOT NULL,
    valor text NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.company_settings OWNER TO lsplacona;

--
-- Name: company_settings_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.company_settings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.company_settings_id_seq OWNER TO lsplacona;

--
-- Name: company_settings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.company_settings_id_seq OWNED BY public.company_settings.id;


--
-- Name: cuentas_corrientes; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.cuentas_corrientes (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    entidad_tipo character varying(20) NOT NULL,
    entidad_id integer NOT NULL,
    tipo character varying(20) NOT NULL,
    monto numeric(18,2) NOT NULL,
    concepto text NOT NULL,
    sale_id integer,
    purchase_id integer,
    production_order_id integer,
    movimiento_id integer,
    created_at timestamp without time zone DEFAULT now(),
    CONSTRAINT cuentas_corrientes_entidad_tipo_check CHECK (((entidad_tipo)::text = ANY ((ARRAY['CLIENTE'::character varying, 'PROVEEDOR'::character varying])::text[]))),
    CONSTRAINT cuentas_corrientes_tipo_check CHECK (((tipo)::text = ANY ((ARRAY['CARGO'::character varying, 'ABONO'::character varying])::text[])))
);


ALTER TABLE public.cuentas_corrientes OWNER TO lsplacona;

--
-- Name: cuentas_corrientes_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.cuentas_corrientes_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.cuentas_corrientes_id_seq OWNER TO lsplacona;

--
-- Name: cuentas_corrientes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.cuentas_corrientes_id_seq OWNED BY public.cuentas_corrientes.id;


--
-- Name: curvas_talles; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.curvas_talles (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    nombre character varying(50) NOT NULL
);


ALTER TABLE public.curvas_talles OWNER TO lsplacona;

--
-- Name: curvas_talles_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.curvas_talles_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.curvas_talles_id_seq OWNER TO lsplacona;

--
-- Name: curvas_talles_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.curvas_talles_id_seq OWNED BY public.curvas_talles.id;


--
-- Name: customers; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.customers (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    taxid character varying(20),
    name character varying(200) NOT NULL,
    address character varying(255),
    email character varying(100),
    phone character varying(50),
    legalname character varying(200),
    ivacondition character varying(50),
    accountbalance numeric(18,2) DEFAULT 0,
    city character varying(100),
    state character varying(100),
    zip_code character varying(20),
    notes text,
    is_web_user boolean DEFAULT false,
    password_hash character varying(255)
);


ALTER TABLE public.customers OWNER TO lsplacona;

--
-- Name: customers_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.customers_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.customers_id_seq OWNER TO lsplacona;

--
-- Name: customers_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.customers_id_seq OWNED BY public.customers.id;


--
-- Name: customertickets; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.customertickets (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    customerid integer NOT NULL,
    createdbyid integer,
    title character varying(200) NOT NULL,
    description text,
    type character varying(50) DEFAULT 'Note'::character varying,
    status character varying(50) DEFAULT 'Open'::character varying,
    priority character varying(50) DEFAULT 'Medium'::character varying,
    duedate date,
    createdat timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updatedat timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.customertickets OWNER TO lsplacona;

--
-- Name: customertickets_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.customertickets_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.customertickets_id_seq OWNER TO lsplacona;

--
-- Name: customertickets_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.customertickets_id_seq OWNED BY public.customertickets.id;


--
-- Name: dailycash; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.dailycash (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    openedat timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    closedat timestamp without time zone,
    userid integer NOT NULL,
    openingbalance numeric(18,2) NOT NULL,
    closingbalance numeric(18,2)
);


ALTER TABLE public.dailycash OWNER TO lsplacona;

--
-- Name: dailycash_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.dailycash_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.dailycash_id_seq OWNER TO lsplacona;

--
-- Name: dailycash_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.dailycash_id_seq OWNED BY public.dailycash.id;


--
-- Name: ecommerce_settings; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.ecommerce_settings (
    empresa_id integer NOT NULL,
    store_slug character varying(255) NOT NULL,
    primary_color character varying(50) DEFAULT '#000000'::character varying,
    logo_url text,
    has_shipping boolean DEFAULT false,
    shipping_cost numeric(15,2) DEFAULT 0,
    has_pickup boolean DEFAULT true,
    is_active boolean DEFAULT false,
    theme character varying(50) DEFAULT 'default'::character varying,
    figma_token character varying(255),
    landing_data jsonb DEFAULT '{}'::jsonb,
    contact_data jsonb DEFAULT '{}'::jsonb
);


ALTER TABLE public.ecommerce_settings OWNER TO lsplacona;

--
-- Name: empresas; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.empresas (
    id integer NOT NULL,
    uuid uuid DEFAULT gen_random_uuid(),
    name character varying(200) NOT NULL,
    razon_social character varying(255),
    cuit character varying(20),
    address text,
    phone character varying(50),
    email character varying(100),
    logo_url text,
    is_active boolean DEFAULT true,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    condicion_iva character varying(100),
    iibb character varying(50),
    inicio_actividades date,
    licence_type character varying DEFAULT 'fixed'::character varying,
    licence_price numeric DEFAULT 0,
    max_users integer DEFAULT 1,
    next_billing_date date,
    grace_period_days integer DEFAULT 10,
    is_blocked_by_licence boolean DEFAULT false,
    max_devices_per_user integer DEFAULT 1
);


ALTER TABLE public.empresas OWNER TO lsplacona;

--
-- Name: empresas_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.empresas_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.empresas_id_seq OWNER TO lsplacona;

--
-- Name: empresas_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.empresas_id_seq OWNED BY public.empresas.id;


--
-- Name: inboundshipmentitems; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.inboundshipmentitems (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    shipmentid integer NOT NULL,
    variantid integer NOT NULL,
    quantity numeric(18,2) NOT NULL,
    costprice numeric(18,2) DEFAULT 0
);


ALTER TABLE public.inboundshipmentitems OWNER TO lsplacona;

--
-- Name: inboundshipmentitems_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.inboundshipmentitems_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.inboundshipmentitems_id_seq OWNER TO lsplacona;

--
-- Name: inboundshipmentitems_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.inboundshipmentitems_id_seq OWNED BY public.inboundshipmentitems.id;


--
-- Name: inboundshipments; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.inboundshipments (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    docnumber character varying(50) NOT NULL,
    providerid integer NOT NULL,
    date timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    status character varying(20) DEFAULT 'Draft'::character varying,
    observations text,
    createdby integer,
    createdat timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT inboundshipments_status_check CHECK (((status)::text = ANY ((ARRAY['Draft'::character varying, 'Confirmed'::character varying, 'Cancelled'::character varying])::text[])))
);


ALTER TABLE public.inboundshipments OWNER TO lsplacona;

--
-- Name: inboundshipments_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.inboundshipments_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.inboundshipments_id_seq OWNER TO lsplacona;

--
-- Name: inboundshipments_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.inboundshipments_id_seq OWNED BY public.inboundshipments.id;


--
-- Name: inputs; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.inputs (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    name character varying(255) NOT NULL,
    unit character varying(50) DEFAULT 'unidad'::character varying NOT NULL,
    stockquantity numeric(15,3) DEFAULT 0,
    minstock numeric(15,3) DEFAULT 0,
    cost numeric(15,2) DEFAULT 0,
    notes text,
    createdat timestamp without time zone DEFAULT now(),
    allow_negative_stock boolean DEFAULT false,
    type character varying(50) DEFAULT 'MP'::character varying,
    stock_reserved numeric(18,3) DEFAULT 0,
    sku character varying(50),
    warehouse_id integer,
    conversion_cost numeric(18,6) DEFAULT 0,
    provider_id integer,
    last_buy_date timestamp without time zone,
    labor_cost numeric(15,4) DEFAULT 0,
    product_type character varying(20) DEFAULT 'MATERIA_PRIMA'::character varying
);


ALTER TABLE public.inputs OWNER TO lsplacona;

--
-- Name: inputs_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.inputs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.inputs_id_seq OWNER TO lsplacona;

--
-- Name: inputs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.inputs_id_seq OWNED BY public.inputs.id;


--
-- Name: ivaconditions; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.ivaconditions (
    id integer NOT NULL,
    name character varying(100) NOT NULL,
    description character varying(255),
    active boolean DEFAULT true,
    empresa_id integer
);


ALTER TABLE public.ivaconditions OWNER TO postgres;

--
-- Name: ivaconditions_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.ivaconditions_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.ivaconditions_id_seq OWNER TO postgres;

--
-- Name: ivaconditions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.ivaconditions_id_seq OWNED BY public.ivaconditions.id;


--
-- Name: ivasettlements; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.ivasettlements (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    year integer NOT NULL,
    month integer NOT NULL,
    totaldebito numeric(15,2) NOT NULL,
    totalcredito numeric(15,2) NOT NULL,
    saldoanterior numeric(15,2) DEFAULT 0,
    saldoresultado numeric(15,2) NOT NULL,
    isclosed boolean DEFAULT false,
    closed_at timestamp without time zone
);


ALTER TABLE public.ivasettlements OWNER TO lsplacona;

--
-- Name: ivasettlements_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.ivasettlements_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.ivasettlements_id_seq OWNER TO lsplacona;

--
-- Name: ivasettlements_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.ivasettlements_id_seq OWNED BY public.ivasettlements.id;


--
-- Name: label_print_history; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.label_print_history (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    source_type character varying(50) NOT NULL,
    source_id integer,
    article_id integer,
    variant_id integer,
    serial_number character varying(100) NOT NULL,
    sku character varying(100),
    product_name character varying(255),
    quantity integer DEFAULT 1,
    printed_at timestamp without time zone DEFAULT now(),
    printed_by integer
);


ALTER TABLE public.label_print_history OWNER TO lsplacona;

--
-- Name: label_print_history_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.label_print_history_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.label_print_history_id_seq OWNER TO lsplacona;

--
-- Name: label_print_history_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.label_print_history_id_seq OWNED BY public.label_print_history.id;


--
-- Name: labor_items; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.labor_items (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    name text NOT NULL,
    type text DEFAULT 'Interna'::text NOT NULL,
    sector_id integer,
    provider_id integer,
    cost numeric DEFAULT 0,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.labor_items OWNER TO lsplacona;

--
-- Name: labor_items_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.labor_items_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.labor_items_id_seq OWNER TO lsplacona;

--
-- Name: labor_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.labor_items_id_seq OWNED BY public.labor_items.id;


--
-- Name: labor_operations; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.labor_operations (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    name character varying(150) NOT NULL,
    code character varying(20),
    type character varying(20) NOT NULL,
    sector_id integer,
    provider_id integer,
    cost_type character varying(20) NOT NULL,
    cost numeric(15,4) DEFAULT 0 NOT NULL,
    unit character varying(30) DEFAULT 'hora'::character varying,
    notes text,
    active boolean DEFAULT true,
    createdat timestamp without time zone DEFAULT now(),
    updatedat timestamp without time zone DEFAULT now(),
    CONSTRAINT labor_operations_cost_type_check CHECK (((cost_type)::text = ANY ((ARRAY['hour'::character varying, 'unit'::character varying])::text[]))),
    CONSTRAINT labor_operations_type_check CHECK (((type)::text = ANY ((ARRAY['Interno'::character varying, 'Externo'::character varying])::text[])))
);


ALTER TABLE public.labor_operations OWNER TO lsplacona;

--
-- Name: labor_operations_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.labor_operations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.labor_operations_id_seq OWNER TO lsplacona;

--
-- Name: labor_operations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.labor_operations_id_seq OWNED BY public.labor_operations.id;


--
-- Name: labor_sectors; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.labor_sectors (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    name text NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    labor_id numeric(3,0)
);


ALTER TABLE public.labor_sectors OWNER TO lsplacona;

--
-- Name: labor_sectors_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.labor_sectors_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.labor_sectors_id_seq OWNER TO lsplacona;

--
-- Name: labor_sectors_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.labor_sectors_id_seq OWNED BY public.labor_sectors.id;


--
-- Name: licence_payments; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.licence_payments (
    id integer NOT NULL,
    empresa_id integer,
    mp_preference_id character varying,
    mp_payment_id character varying,
    amount numeric,
    status character varying,
    billing_period_start date,
    billing_period_end date,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.licence_payments OWNER TO lsplacona;

--
-- Name: licence_payments_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.licence_payments_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.licence_payments_id_seq OWNER TO lsplacona;

--
-- Name: licence_payments_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.licence_payments_id_seq OWNED BY public.licence_payments.id;


--
-- Name: manualremitoitems; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.manualremitoitems (
    id integer NOT NULL,
    remitoid integer,
    variantid integer,
    description text,
    quantity numeric(18,2),
    unitprice numeric(18,2) DEFAULT 0,
    ivarate numeric(5,2) DEFAULT 21,
    input_id integer,
    poid integer
);


ALTER TABLE public.manualremitoitems OWNER TO lsplacona;

--
-- Name: manualremitoitems_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.manualremitoitems_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.manualremitoitems_id_seq OWNER TO lsplacona;

--
-- Name: manualremitoitems_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.manualremitoitems_id_seq OWNED BY public.manualremitoitems.id;


--
-- Name: manualremitos; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.manualremitos (
    id integer NOT NULL,
    empresa_id integer,
    providerid integer,
    remitonumber character varying(50),
    docdate date,
    providername character varying(200),
    notes text,
    status character varying(20) DEFAULT 'Pending'::character varying,
    createdat timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    poid integer,
    freight numeric(18,2) DEFAULT 0,
    labels_printed boolean DEFAULT false,
    internal_number character varying(20)
);


ALTER TABLE public.manualremitos OWNER TO lsplacona;

--
-- Name: manualremitos_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.manualremitos_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.manualremitos_id_seq OWNER TO lsplacona;

--
-- Name: manualremitos_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.manualremitos_id_seq OWNED BY public.manualremitos.id;


--
-- Name: medios_pago; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.medios_pago (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    nombre character varying(100) NOT NULL,
    tipo character varying(50) NOT NULL,
    caja_destino_id integer,
    is_active boolean DEFAULT true,
    created_at timestamp without time zone DEFAULT now()
);


ALTER TABLE public.medios_pago OWNER TO lsplacona;

--
-- Name: medios_pago_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.medios_pago_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.medios_pago_id_seq OWNER TO lsplacona;

--
-- Name: medios_pago_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.medios_pago_id_seq OWNED BY public.medios_pago.id;


--
-- Name: movimientos; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.movimientos (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    tipo character varying(50) NOT NULL,
    categoria_id integer,
    caja_id integer,
    caja_destino_id integer,
    monto numeric(12,2) NOT NULL,
    concepto text,
    metodo_pago character varying(50) DEFAULT 'EFECTIVO'::character varying,
    referencia character varying(255),
    afip_cae character varying(50),
    afip_cae_vto date,
    afip_ptovta integer,
    afip_cbte_tipo integer,
    doc_tipo integer,
    doc_nro character varying(20),
    estado character varying(50) DEFAULT 'PENDIENTE'::character varying,
    sale_id integer,
    provider_id integer,
    user_id integer,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    pointsofsale_id integer,
    purchase_id integer,
    production_order_id integer
);


ALTER TABLE public.movimientos OWNER TO postgres;

--
-- Name: movimientos_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.movimientos_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.movimientos_id_seq OWNER TO postgres;

--
-- Name: movimientos_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.movimientos_id_seq OWNED BY public.movimientos.id;


--
-- Name: paletas_colores; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.paletas_colores (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    nombre character varying(100) NOT NULL
);


ALTER TABLE public.paletas_colores OWNER TO lsplacona;

--
-- Name: paletas_colores_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.paletas_colores_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.paletas_colores_id_seq OWNER TO lsplacona;

--
-- Name: paletas_colores_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.paletas_colores_id_seq OWNED BY public.paletas_colores.id;


--
-- Name: payment_orders; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.payment_orders (
    id integer NOT NULL,
    empresa_id integer,
    order_number character varying(50),
    provider_id integer,
    created_at timestamp without time zone DEFAULT now(),
    total numeric(15,2),
    data jsonb,
    status character varying(20) DEFAULT 'activo'::character varying
);


ALTER TABLE public.payment_orders OWNER TO lsplacona;

--
-- Name: payment_orders_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.payment_orders_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.payment_orders_id_seq OWNER TO lsplacona;

--
-- Name: payment_orders_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.payment_orders_id_seq OWNED BY public.payment_orders.id;


--
-- Name: paymentconditions; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.paymentconditions (
    id integer NOT NULL,
    name character varying(100) NOT NULL,
    days integer,
    description character varying(255),
    active boolean DEFAULT true,
    empresa_id integer
);


ALTER TABLE public.paymentconditions OWNER TO postgres;

--
-- Name: paymentconditions_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.paymentconditions_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.paymentconditions_id_seq OWNER TO postgres;

--
-- Name: paymentconditions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.paymentconditions_id_seq OWNED BY public.paymentconditions.id;


--
-- Name: payments; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.payments (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    saleid integer NOT NULL,
    method character varying(50) NOT NULL,
    amount numeric(18,2) NOT NULL,
    referencedata character varying(100)
);


ALTER TABLE public.payments OWNER TO lsplacona;

--
-- Name: payments_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.payments_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.payments_id_seq OWNER TO lsplacona;

--
-- Name: payments_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.payments_id_seq OWNED BY public.payments.id;


--
-- Name: pointsofsale; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.pointsofsale (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    number integer NOT NULL,
    name character varying(100) NOT NULL,
    address character varying(255),
    type text DEFAULT 'Electronic'::character varying,
    isactive boolean DEFAULT true
);


ALTER TABLE public.pointsofsale OWNER TO lsplacona;

--
-- Name: pointsofsale_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.pointsofsale_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.pointsofsale_id_seq OWNER TO lsplacona;

--
-- Name: pointsofsale_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.pointsofsale_id_seq OWNED BY public.pointsofsale.id;


--
-- Name: pricehistory; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.pricehistory (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    articleid integer NOT NULL,
    datefrom timestamp without time zone NOT NULL,
    cost numeric(18,2) NOT NULL,
    taxrate numeric(5,2) DEFAULT 21.00,
    margin numeric(5,2) NOT NULL,
    retailprice numeric(18,2) NOT NULL,
    currency character varying(3) DEFAULT 'ARS'::character varying
);


ALTER TABLE public.pricehistory OWNER TO lsplacona;

--
-- Name: pricehistory_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.pricehistory_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.pricehistory_id_seq OWNER TO lsplacona;

--
-- Name: pricehistory_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.pricehistory_id_seq OWNED BY public.pricehistory.id;


--
-- Name: pricelists; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.pricelists (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    name character varying(100) NOT NULL,
    description character varying(255),
    active boolean DEFAULT true,
    validfrom timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    validto timestamp without time zone,
    isdefault boolean DEFAULT false,
    type character varying(20) DEFAULT 'Sales'::character varying,
    providerid integer
);


ALTER TABLE public.pricelists OWNER TO lsplacona;

--
-- Name: pricelists_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.pricelists_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.pricelists_id_seq OWNER TO lsplacona;

--
-- Name: pricelists_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.pricelists_id_seq OWNED BY public.pricelists.id;


--
-- Name: prices; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.prices (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    variantid integer,
    price numeric(18,2) NOT NULL,
    validfrom timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    pricelistid integer DEFAULT 1,
    inputid integer
);


ALTER TABLE public.prices OWNER TO lsplacona;

--
-- Name: prices_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.prices_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.prices_id_seq OWNER TO lsplacona;

--
-- Name: prices_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.prices_id_seq OWNED BY public.prices.id;


--
-- Name: production_order_items; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.production_order_items (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    order_id integer,
    recipeid integer,
    qty_requested numeric(15,3) NOT NULL,
    qty_produced numeric(15,3) DEFAULT NULL::numeric,
    cost_estimated numeric(15,2) DEFAULT 0,
    cost_real numeric(15,2) DEFAULT NULL::numeric,
    createdat timestamp without time zone DEFAULT now()
);


ALTER TABLE public.production_order_items OWNER TO lsplacona;

--
-- Name: production_order_items_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.production_order_items_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.production_order_items_id_seq OWNER TO lsplacona;

--
-- Name: production_order_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.production_order_items_id_seq OWNED BY public.production_order_items.id;


--
-- Name: production_orders; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.production_orders (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    recipeid integer,
    qty_requested numeric(15,3),
    qty_produced numeric(15,3) DEFAULT NULL::numeric,
    cost_estimated numeric(15,2) DEFAULT 0,
    cost_real numeric(15,2) DEFAULT NULL::numeric,
    status character varying(50) DEFAULT 'Pendiente'::character varying,
    notes text,
    created_by integer,
    createdat timestamp without time zone DEFAULT now(),
    completedat timestamp without time zone,
    warehouse_origin_id integer,
    warehouse_wip_id integer,
    warehouse_dest_id integer,
    parent_order_id integer,
    labels_printed boolean DEFAULT false,
    quality_approved boolean DEFAULT false
);


ALTER TABLE public.production_orders OWNER TO lsplacona;

--
-- Name: production_orders_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.production_orders_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.production_orders_id_seq OWNER TO lsplacona;

--
-- Name: production_orders_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.production_orders_id_seq OWNED BY public.production_orders.id;


--
-- Name: production_sectors; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.production_sectors (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    name text NOT NULL,
    type text DEFAULT 'Interno'::text,
    base_cost numeric(15,2) DEFAULT 0,
    code character varying(20),
    description text,
    active "char",
    updatedat timestamp without time zone DEFAULT now(),
    expense_type text,
    default_approver_id integer,
    accounting_account character varying(50),
    default_approver_role_id integer
);


ALTER TABLE public.production_sectors OWNER TO lsplacona;

--
-- Name: production_sectors_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.production_sectors_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.production_sectors_id_seq OWNER TO lsplacona;

--
-- Name: production_sectors_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.production_sectors_id_seq OWNED BY public.production_sectors.id;


--
-- Name: provider_prices; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.provider_prices (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    providerid integer NOT NULL,
    variantid integer,
    price numeric NOT NULL,
    validfrom timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    notes text,
    input_id integer
);


ALTER TABLE public.provider_prices OWNER TO lsplacona;

--
-- Name: provider_prices_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.provider_prices_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.provider_prices_id_seq OWNER TO lsplacona;

--
-- Name: provider_prices_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.provider_prices_id_seq OWNED BY public.provider_prices.id;


--
-- Name: providerclassifications; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.providerclassifications (
    id integer NOT NULL,
    name character varying(100) NOT NULL,
    description character varying(255),
    active boolean DEFAULT true,
    empresa_id integer
);


ALTER TABLE public.providerclassifications OWNER TO postgres;

--
-- Name: providerclassifications_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.providerclassifications_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.providerclassifications_id_seq OWNER TO postgres;

--
-- Name: providerclassifications_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.providerclassifications_id_seq OWNED BY public.providerclassifications.id;


--
-- Name: providercontacts; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.providercontacts (
    id integer NOT NULL,
    providerid integer NOT NULL,
    name character varying(255) NOT NULL,
    phone character varying(50),
    email character varying(255),
    notes text,
    createdat timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    empresa_id integer
);


ALTER TABLE public.providercontacts OWNER TO postgres;

--
-- Name: providercontacts_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.providercontacts_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.providercontacts_id_seq OWNER TO postgres;

--
-- Name: providercontacts_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.providercontacts_id_seq OWNED BY public.providercontacts.id;


--
-- Name: providers; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.providers (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    taxid character varying(20) NOT NULL,
    name character varying(200) NOT NULL,
    legalname character varying(200),
    ivacondition character varying(50),
    grossincome character varying(50),
    address character varying(255),
    addressstreet character varying(255),
    addressnumber character varying(20),
    addressfloor character varying(20),
    addressdept character varying(20),
    addresscity character varying(100),
    addresspostalcode character varying(20),
    addressprovince character varying(100),
    addresscountry character varying(100) DEFAULT 'Argentina'::character varying,
    email character varying(100),
    phone character varying(50),
    mobile character varying(50),
    fax character varying(50),
    website character varying(255),
    classification character varying(50),
    paymentcondition character varying(50),
    pricelist character varying(50),
    logo text,
    anniversarydate date,
    observations text,
    accountbalance numeric(18,2) DEFAULT 0,
    active boolean DEFAULT true,
    createdat timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updatedat timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.providers OWNER TO lsplacona;

--
-- Name: providers_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.providers_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.providers_id_seq OWNER TO lsplacona;

--
-- Name: providers_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.providers_id_seq OWNED BY public.providers.id;


--
-- Name: purchase_order_items; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.purchase_order_items (
    id integer NOT NULL,
    poid integer,
    empresa_id integer NOT NULL,
    variantid integer,
    input_id integer,
    description text,
    quantity numeric(15,2) NOT NULL,
    received_qty numeric(15,2) DEFAULT 0,
    unit_price numeric(15,2) DEFAULT 0,
    iva_rate numeric(5,2) DEFAULT 21,
    linetotal numeric(15,2) DEFAULT 0
);


ALTER TABLE public.purchase_order_items OWNER TO lsplacona;

--
-- Name: purchase_order_items_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.purchase_order_items_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.purchase_order_items_id_seq OWNER TO lsplacona;

--
-- Name: purchase_order_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.purchase_order_items_id_seq OWNED BY public.purchase_order_items.id;


--
-- Name: purchase_orders; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.purchase_orders (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    providerid integer NOT NULL,
    ordernumber character varying(50) NOT NULL,
    docdate date DEFAULT CURRENT_DATE NOT NULL,
    delivery_date date,
    status character varying(20) DEFAULT 'Pending'::character varying,
    notes text,
    total_neto numeric(15,2) DEFAULT 0,
    total_iva numeric(15,2) DEFAULT 0,
    total_final numeric(15,2) DEFAULT 0,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    user_id integer,
    quote_request_id integer
);


ALTER TABLE public.purchase_orders OWNER TO lsplacona;

--
-- Name: purchase_orders_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.purchase_orders_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.purchase_orders_id_seq OWNER TO lsplacona;

--
-- Name: purchase_orders_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.purchase_orders_id_seq OWNED BY public.purchase_orders.id;


--
-- Name: purchaseitems; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.purchaseitems (
    id integer NOT NULL,
    purchaseid integer NOT NULL,
    empresa_id integer NOT NULL,
    description text NOT NULL,
    quantity numeric(15,2) NOT NULL,
    unitprice numeric(15,2) NOT NULL,
    ivarate numeric(5,2) NOT NULL,
    ivaamount numeric(15,2) NOT NULL,
    linetotal numeric(15,2) NOT NULL,
    variantid integer,
    receivedquantity numeric(18,2) DEFAULT 0,
    input_id integer
);


ALTER TABLE public.purchaseitems OWNER TO lsplacona;

--
-- Name: purchaseitems_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.purchaseitems_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.purchaseitems_id_seq OWNER TO lsplacona;

--
-- Name: purchaseitems_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.purchaseitems_id_seq OWNED BY public.purchaseitems.id;


--
-- Name: purchases; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.purchases (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    providerid integer NOT NULL,
    doctype character varying(50) NOT NULL,
    docnumber character varying(50) NOT NULL,
    docdate date NOT NULL,
    netovalue numeric(15,2) DEFAULT 0,
    ivavalue numeric(15,2) DEFAULT 0,
    impinterno numeric(15,2) DEFAULT 0,
    percepcioniva numeric(15,2) DEFAULT 0,
    percepcioniibb numeric(15,2) DEFAULT 0,
    total numeric(15,2) NOT NULL,
    notes text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    pricelistid integer,
    remitonumber character varying(50),
    deliverytype character varying(20) DEFAULT 'Inmediata'::character varying,
    linkedremitoid integer,
    user_id integer,
    tipo_documento_id integer,
    parent_purchase_id integer,
    is_rectificativa boolean DEFAULT false,
    source_order_id integer
);


ALTER TABLE public.purchases OWNER TO lsplacona;

--
-- Name: purchases_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.purchases_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.purchases_id_seq OWNER TO lsplacona;

--
-- Name: purchases_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.purchases_id_seq OWNED BY public.purchases.id;


--
-- Name: quote_details; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.quote_details (
    id integer NOT NULL,
    request_id integer,
    variant_id integer,
    input_id integer,
    description text,
    quantity numeric(15,2) NOT NULL,
    is_stock boolean DEFAULT true,
    category_id integer,
    provider_id integer,
    price_unit numeric(15,2)
);


ALTER TABLE public.quote_details OWNER TO lsplacona;

--
-- Name: quote_details_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.quote_details_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.quote_details_id_seq OWNER TO lsplacona;

--
-- Name: quote_details_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.quote_details_id_seq OWNED BY public.quote_details.id;


--
-- Name: quote_item_prices; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.quote_item_prices (
    id integer NOT NULL,
    detail_id integer,
    provider_id integer,
    price_unit numeric(15,2),
    delivery_days integer,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    status text DEFAULT 'pendiente'::text
);


ALTER TABLE public.quote_item_prices OWNER TO lsplacona;

--
-- Name: quote_item_prices_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.quote_item_prices_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.quote_item_prices_id_seq OWNER TO lsplacona;

--
-- Name: quote_item_prices_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.quote_item_prices_id_seq OWNED BY public.quote_item_prices.id;


--
-- Name: quote_offers; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.quote_offers (
    id integer NOT NULL,
    request_id integer,
    provider_id integer,
    price_unit numeric(15,2) NOT NULL,
    delivery_days integer,
    is_selected boolean DEFAULT false
);


ALTER TABLE public.quote_offers OWNER TO lsplacona;

--
-- Name: quote_offers_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.quote_offers_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.quote_offers_id_seq OWNER TO lsplacona;

--
-- Name: quote_offers_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.quote_offers_id_seq OWNED BY public.quote_offers.id;


--
-- Name: quote_requests; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.quote_requests (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    solicitud_nro text NOT NULL,
    fecha_creacion timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    fecha_validez date,
    status text DEFAULT 'Borrador'::text NOT NULL,
    notes text,
    user_id_solicitante integer,
    sector_id integer,
    tipo_destino text DEFAULT 'Reposicion'::text,
    prioridad text DEFAULT 'Media'::text,
    purchase_order_id integer
);


ALTER TABLE public.quote_requests OWNER TO lsplacona;

--
-- Name: quote_requests_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.quote_requests_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.quote_requests_id_seq OWNER TO lsplacona;

--
-- Name: quote_requests_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.quote_requests_id_seq OWNED BY public.quote_requests.id;


--
-- Name: receipts; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.receipts (
    id integer NOT NULL,
    empresa_id integer,
    receipt_number character varying(50),
    customer_id integer,
    created_at timestamp without time zone DEFAULT now(),
    total numeric(15,2),
    data jsonb,
    status character varying(20) DEFAULT 'activo'::character varying,
    cancelled_at timestamp without time zone,
    cancelled_by integer,
    cancellation_reason text
);


ALTER TABLE public.receipts OWNER TO lsplacona;

--
-- Name: receipts_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.receipts_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.receipts_id_seq OWNER TO lsplacona;

--
-- Name: receipts_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.receipts_id_seq OWNED BY public.receipts.id;


--
-- Name: recipe_items; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.recipe_items (
    id integer NOT NULL,
    recipeid integer,
    inputid integer,
    quantity numeric(15,4) NOT NULL,
    child_recipeid integer
);


ALTER TABLE public.recipe_items OWNER TO lsplacona;

--
-- Name: recipe_items_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.recipe_items_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.recipe_items_id_seq OWNER TO lsplacona;

--
-- Name: recipe_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.recipe_items_id_seq OWNED BY public.recipe_items.id;


--
-- Name: recipe_labor; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.recipe_labor (
    id integer NOT NULL,
    recipe_id integer,
    labor_id integer,
    quantity numeric DEFAULT 1,
    empresa_id integer,
    sequence_order integer DEFAULT 0,
    notes text,
    createdat timestamp without time zone DEFAULT now()
);


ALTER TABLE public.recipe_labor OWNER TO lsplacona;

--
-- Name: recipe_labor_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.recipe_labor_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.recipe_labor_id_seq OWNER TO lsplacona;

--
-- Name: recipe_labor_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.recipe_labor_id_seq OWNED BY public.recipe_labor.id;


--
-- Name: recipes; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.recipes (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    name character varying(255) NOT NULL,
    variantid integer,
    qty_produced numeric(15,3) DEFAULT 1,
    notes text,
    active boolean DEFAULT true,
    createdat timestamp without time zone DEFAULT now(),
    input_id integer,
    recipe_type character varying(10) DEFAULT 'PT'::character varying,
    labor_cost numeric(15,4) DEFAULT 0
);


ALTER TABLE public.recipes OWNER TO lsplacona;

--
-- Name: recipes_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.recipes_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.recipes_id_seq OWNER TO lsplacona;

--
-- Name: recipes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.recipes_id_seq OWNED BY public.recipes.id;


--
-- Name: roles; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.roles (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    name character varying(100) NOT NULL,
    permissions jsonb DEFAULT '{}'::jsonb,
    issystem boolean DEFAULT false,
    createdat timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.roles OWNER TO lsplacona;

--
-- Name: roles_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.roles_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.roles_id_seq OWNER TO lsplacona;

--
-- Name: roles_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.roles_id_seq OWNED BY public.roles.id;


--
-- Name: saas_settings; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.saas_settings (
    clave character varying(50) NOT NULL,
    valor text,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.saas_settings OWNER TO lsplacona;

--
-- Name: sale_order_items; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.sale_order_items (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    order_id integer NOT NULL,
    variant_id integer,
    quantity numeric(18,3) NOT NULL,
    unit_price numeric(18,2) DEFAULT 0,
    subtotal numeric(18,2) DEFAULT 0
);


ALTER TABLE public.sale_order_items OWNER TO lsplacona;

--
-- Name: sale_order_items_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.sale_order_items_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.sale_order_items_id_seq OWNER TO lsplacona;

--
-- Name: sale_order_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.sale_order_items_id_seq OWNED BY public.sale_order_items.id;


--
-- Name: sale_orders; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.sale_orders (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    customer_id integer,
    salesperson_id integer,
    status character varying(30) DEFAULT 'pending'::character varying,
    total numeric(18,2) DEFAULT 0,
    notes text,
    created_by integer,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    confirmed_at timestamp without time zone,
    completed_at timestamp without time zone
);


ALTER TABLE public.sale_orders OWNER TO lsplacona;

--
-- Name: sale_orders_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.sale_orders_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.sale_orders_id_seq OWNER TO lsplacona;

--
-- Name: sale_orders_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.sale_orders_id_seq OWNED BY public.sale_orders.id;


--
-- Name: saleitems; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.saleitems (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    saleid integer NOT NULL,
    variantid integer,
    quantity numeric(18,2) NOT NULL,
    unitprice numeric(18,2) NOT NULL,
    linetotal numeric(18,2) NOT NULL,
    description character varying(255)
);


ALTER TABLE public.saleitems OWNER TO lsplacona;

--
-- Name: saleitems_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.saleitems_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.saleitems_id_seq OWNER TO lsplacona;

--
-- Name: saleitems_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.saleitems_id_seq OWNED BY public.saleitems.id;


--
-- Name: sales; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.sales (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    doctype character varying(20) NOT NULL,
    docnumber character varying(50) NOT NULL,
    date timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    customerid integer,
    salespersonid integer,
    dailycashid integer NOT NULL,
    subtotal numeric(18,2) NOT NULL,
    discount numeric(18,2) DEFAULT 0,
    total numeric(18,2) NOT NULL,
    status character varying(20) DEFAULT 'Completed'::character varying,
    afip_cae character varying(50),
    afip_cae_vto date,
    afip_ptovta integer,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    afip_tipocpbt integer,
    iva numeric(18,2) DEFAULT 0,
    parent_sale_id integer,
    external_receipt character varying(255),
    customer_name_manual character varying(255),
    manual_customer_name character varying(255),
    notes text,
    origin character varying(50) DEFAULT 'ERP'::character varying
);


ALTER TABLE public.sales OWNER TO lsplacona;

--
-- Name: sales_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.sales_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.sales_id_seq OWNER TO lsplacona;

--
-- Name: sales_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.sales_id_seq OWNED BY public.sales.id;


--
-- Name: salespersons; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.salespersons (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    name character varying(100) NOT NULL,
    commissionrate numeric(5,2) DEFAULT 0,
    defaultptovtaid integer,
    isactive boolean DEFAULT true
);


ALTER TABLE public.salespersons OWNER TO lsplacona;

--
-- Name: salespersons_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.salespersons_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.salespersons_id_seq OWNER TO lsplacona;

--
-- Name: salespersons_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.salespersons_id_seq OWNED BY public.salespersons.id;


--
-- Name: sizegrids; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.sizegrids (
    id integer NOT NULL,
    name character varying(50) NOT NULL,
    empresa_id integer
);


ALTER TABLE public.sizegrids OWNER TO postgres;

--
-- Name: sizegrids_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.sizegrids_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.sizegrids_id_seq OWNER TO postgres;

--
-- Name: sizegrids_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.sizegrids_id_seq OWNED BY public.sizegrids.id;


--
-- Name: sizes; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.sizes (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    gridid integer NOT NULL,
    code character varying(10) NOT NULL,
    sortorder integer NOT NULL
);


ALTER TABLE public.sizes OWNER TO lsplacona;

--
-- Name: sizes_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.sizes_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.sizes_id_seq OWNER TO lsplacona;

--
-- Name: sizes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.sizes_id_seq OWNED BY public.sizes.id;


--
-- Name: stock_by_warehouse; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.stock_by_warehouse (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    warehouse_id integer NOT NULL,
    variant_id integer,
    input_id integer,
    quantity numeric(18,4) DEFAULT 0,
    reserved numeric(18,4) DEFAULT 0,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_stock_item CHECK ((((variant_id IS NOT NULL) AND (input_id IS NULL)) OR ((variant_id IS NULL) AND (input_id IS NOT NULL))))
);


ALTER TABLE public.stock_by_warehouse OWNER TO lsplacona;

--
-- Name: stock_by_warehouse_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.stock_by_warehouse_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.stock_by_warehouse_id_seq OWNER TO lsplacona;

--
-- Name: stock_by_warehouse_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.stock_by_warehouse_id_seq OWNED BY public.stock_by_warehouse.id;


--
-- Name: stock_reservations; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.stock_reservations (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    variant_id integer,
    input_id integer,
    order_type character varying(30) NOT NULL,
    order_id integer NOT NULL,
    quantity numeric(18,3) NOT NULL,
    status character varying(20) DEFAULT 'active'::character varying,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.stock_reservations OWNER TO lsplacona;

--
-- Name: stock_reservations_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.stock_reservations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.stock_reservations_id_seq OWNER TO lsplacona;

--
-- Name: stock_reservations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.stock_reservations_id_seq OWNED BY public.stock_reservations.id;


--
-- Name: taxonomies; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.taxonomies (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    type character varying(50) NOT NULL,
    name character varying(100) NOT NULL,
    parentid integer
);


ALTER TABLE public.taxonomies OWNER TO lsplacona;

--
-- Name: taxonomies_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.taxonomies_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.taxonomies_id_seq OWNER TO lsplacona;

--
-- Name: taxonomies_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.taxonomies_id_seq OWNED BY public.taxonomies.id;


--
-- Name: user_devices; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.user_devices (
    id integer NOT NULL,
    user_id integer,
    fingerprint_hash character varying NOT NULL,
    device_info character varying,
    last_login timestamp without time zone,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.user_devices OWNER TO lsplacona;

--
-- Name: user_devices_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.user_devices_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.user_devices_id_seq OWNER TO lsplacona;

--
-- Name: user_devices_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.user_devices_id_seq OWNED BY public.user_devices.id;


--
-- Name: users; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.users (
    id integer NOT NULL,
    empresa_id integer,
    username character varying(50) NOT NULL,
    passwordhash text NOT NULL,
    role character varying(20) DEFAULT 'Sales'::character varying,
    realname character varying(100),
    createdat timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    salespersonid integer,
    roleid integer,
    pointsofsale_id integer,
    default_caja_id integer,
    default_sector_id integer,
    is_active boolean DEFAULT true,
    custom_max_devices integer,
    CONSTRAINT users_role_check CHECK (((role)::text = ANY ((ARRAY['Admin'::character varying, 'Manager'::character varying, 'Sales'::character varying, 'SUPERADMIN'::character varying, 'USER_EMPRESA'::character varying])::text[])))
);


ALTER TABLE public.users OWNER TO lsplacona;

--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.users_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.users_id_seq OWNER TO lsplacona;

--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: variants; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.variants (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    articleid integer NOT NULL,
    colorid integer NOT NULL,
    sizeid integer NOT NULL,
    barcode character varying(50),
    barcode_proveedor character varying(100),
    stockquantity numeric(18,2) DEFAULT 0,
    minstock numeric(18,2) DEFAULT 0,
    maxstock numeric(18,2) DEFAULT 0,
    costo_reposicion numeric DEFAULT 0,
    margen_seguridad numeric DEFAULT 20,
    margin_alert boolean DEFAULT false,
    last_buy_date timestamp without time zone,
    stock_reserved numeric(18,3) DEFAULT 0,
    production_cost numeric(15,2) DEFAULT 0,
    last_real_cost numeric(15,2) DEFAULT 0,
    costo_promedio numeric(18,2) DEFAULT 0,
    costo_ultima_compra numeric(18,2) DEFAULT 0,
    landed_cost_coefficient numeric(18,2) DEFAULT 1,
    product_type character varying(20) DEFAULT 'REVENTA'::character varying
);


ALTER TABLE public.variants OWNER TO lsplacona;

--
-- Name: variants_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.variants_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.variants_id_seq OWNER TO lsplacona;

--
-- Name: variants_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.variants_id_seq OWNED BY public.variants.id;


--
-- Name: warehouses; Type: TABLE; Schema: public; Owner: lsplacona
--

CREATE TABLE public.warehouses (
    id integer NOT NULL,
    empresa_id integer NOT NULL,
    name character varying(255) NOT NULL,
    type character varying(50) NOT NULL,
    is_default boolean DEFAULT false,
    createdat timestamp without time zone DEFAULT now()
);


ALTER TABLE public.warehouses OWNER TO lsplacona;

--
-- Name: warehouses_id_seq; Type: SEQUENCE; Schema: public; Owner: lsplacona
--

CREATE SEQUENCE public.warehouses_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.warehouses_id_seq OWNER TO lsplacona;

--
-- Name: warehouses_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: lsplacona
--

ALTER SEQUENCE public.warehouses_id_seq OWNED BY public.warehouses.id;


--
-- Name: afip_config id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.afip_config ALTER COLUMN id SET DEFAULT nextval('public.afip_config_id_seq'::regclass);


--
-- Name: approval_requests id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.approval_requests ALTER COLUMN id SET DEFAULT nextval('public.approval_requests_id_seq'::regclass);


--
-- Name: articles id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.articles ALTER COLUMN id SET DEFAULT nextval('public.articles_id_seq'::regclass);


--
-- Name: cajas id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.cajas ALTER COLUMN id SET DEFAULT nextval('public.cajas_id_seq'::regclass);


--
-- Name: centros_costo id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.centros_costo ALTER COLUMN id SET DEFAULT nextval('public.centros_costo_id_seq'::regclass);


--
-- Name: colors id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.colors ALTER COLUMN id SET DEFAULT nextval('public.colors_id_seq'::regclass);


--
-- Name: company_settings id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.company_settings ALTER COLUMN id SET DEFAULT nextval('public.company_settings_id_seq'::regclass);


--
-- Name: cuentas_corrientes id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.cuentas_corrientes ALTER COLUMN id SET DEFAULT nextval('public.cuentas_corrientes_id_seq'::regclass);


--
-- Name: curvas_talles id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.curvas_talles ALTER COLUMN id SET DEFAULT nextval('public.curvas_talles_id_seq'::regclass);


--
-- Name: customers id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.customers ALTER COLUMN id SET DEFAULT nextval('public.customers_id_seq'::regclass);


--
-- Name: customertickets id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.customertickets ALTER COLUMN id SET DEFAULT nextval('public.customertickets_id_seq'::regclass);


--
-- Name: dailycash id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.dailycash ALTER COLUMN id SET DEFAULT nextval('public.dailycash_id_seq'::regclass);


--
-- Name: empresas id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.empresas ALTER COLUMN id SET DEFAULT nextval('public.empresas_id_seq'::regclass);


--
-- Name: inboundshipmentitems id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.inboundshipmentitems ALTER COLUMN id SET DEFAULT nextval('public.inboundshipmentitems_id_seq'::regclass);


--
-- Name: inboundshipments id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.inboundshipments ALTER COLUMN id SET DEFAULT nextval('public.inboundshipments_id_seq'::regclass);


--
-- Name: inputs id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.inputs ALTER COLUMN id SET DEFAULT nextval('public.inputs_id_seq'::regclass);


--
-- Name: ivaconditions id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ivaconditions ALTER COLUMN id SET DEFAULT nextval('public.ivaconditions_id_seq'::regclass);


--
-- Name: ivasettlements id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.ivasettlements ALTER COLUMN id SET DEFAULT nextval('public.ivasettlements_id_seq'::regclass);


--
-- Name: label_print_history id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.label_print_history ALTER COLUMN id SET DEFAULT nextval('public.label_print_history_id_seq'::regclass);


--
-- Name: labor_items id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.labor_items ALTER COLUMN id SET DEFAULT nextval('public.labor_items_id_seq'::regclass);


--
-- Name: labor_operations id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.labor_operations ALTER COLUMN id SET DEFAULT nextval('public.labor_operations_id_seq'::regclass);


--
-- Name: labor_sectors id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.labor_sectors ALTER COLUMN id SET DEFAULT nextval('public.labor_sectors_id_seq'::regclass);


--
-- Name: licence_payments id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.licence_payments ALTER COLUMN id SET DEFAULT nextval('public.licence_payments_id_seq'::regclass);


--
-- Name: manualremitoitems id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.manualremitoitems ALTER COLUMN id SET DEFAULT nextval('public.manualremitoitems_id_seq'::regclass);


--
-- Name: manualremitos id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.manualremitos ALTER COLUMN id SET DEFAULT nextval('public.manualremitos_id_seq'::regclass);


--
-- Name: medios_pago id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.medios_pago ALTER COLUMN id SET DEFAULT nextval('public.medios_pago_id_seq'::regclass);


--
-- Name: movimientos id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.movimientos ALTER COLUMN id SET DEFAULT nextval('public.movimientos_id_seq'::regclass);


--
-- Name: paletas_colores id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.paletas_colores ALTER COLUMN id SET DEFAULT nextval('public.paletas_colores_id_seq'::regclass);


--
-- Name: payment_orders id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.payment_orders ALTER COLUMN id SET DEFAULT nextval('public.payment_orders_id_seq'::regclass);


--
-- Name: paymentconditions id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.paymentconditions ALTER COLUMN id SET DEFAULT nextval('public.paymentconditions_id_seq'::regclass);


--
-- Name: payments id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.payments ALTER COLUMN id SET DEFAULT nextval('public.payments_id_seq'::regclass);


--
-- Name: pointsofsale id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.pointsofsale ALTER COLUMN id SET DEFAULT nextval('public.pointsofsale_id_seq'::regclass);


--
-- Name: pricehistory id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.pricehistory ALTER COLUMN id SET DEFAULT nextval('public.pricehistory_id_seq'::regclass);


--
-- Name: pricelists id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.pricelists ALTER COLUMN id SET DEFAULT nextval('public.pricelists_id_seq'::regclass);


--
-- Name: prices id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.prices ALTER COLUMN id SET DEFAULT nextval('public.prices_id_seq'::regclass);


--
-- Name: production_order_items id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.production_order_items ALTER COLUMN id SET DEFAULT nextval('public.production_order_items_id_seq'::regclass);


--
-- Name: production_orders id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.production_orders ALTER COLUMN id SET DEFAULT nextval('public.production_orders_id_seq'::regclass);


--
-- Name: production_sectors id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.production_sectors ALTER COLUMN id SET DEFAULT nextval('public.production_sectors_id_seq'::regclass);


--
-- Name: provider_prices id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.provider_prices ALTER COLUMN id SET DEFAULT nextval('public.provider_prices_id_seq'::regclass);


--
-- Name: providerclassifications id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.providerclassifications ALTER COLUMN id SET DEFAULT nextval('public.providerclassifications_id_seq'::regclass);


--
-- Name: providercontacts id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.providercontacts ALTER COLUMN id SET DEFAULT nextval('public.providercontacts_id_seq'::regclass);


--
-- Name: providers id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.providers ALTER COLUMN id SET DEFAULT nextval('public.providers_id_seq'::regclass);


--
-- Name: purchase_order_items id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.purchase_order_items ALTER COLUMN id SET DEFAULT nextval('public.purchase_order_items_id_seq'::regclass);


--
-- Name: purchase_orders id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.purchase_orders ALTER COLUMN id SET DEFAULT nextval('public.purchase_orders_id_seq'::regclass);


--
-- Name: purchaseitems id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.purchaseitems ALTER COLUMN id SET DEFAULT nextval('public.purchaseitems_id_seq'::regclass);


--
-- Name: purchases id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.purchases ALTER COLUMN id SET DEFAULT nextval('public.purchases_id_seq'::regclass);


--
-- Name: quote_details id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.quote_details ALTER COLUMN id SET DEFAULT nextval('public.quote_details_id_seq'::regclass);


--
-- Name: quote_item_prices id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.quote_item_prices ALTER COLUMN id SET DEFAULT nextval('public.quote_item_prices_id_seq'::regclass);


--
-- Name: quote_offers id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.quote_offers ALTER COLUMN id SET DEFAULT nextval('public.quote_offers_id_seq'::regclass);


--
-- Name: quote_requests id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.quote_requests ALTER COLUMN id SET DEFAULT nextval('public.quote_requests_id_seq'::regclass);


--
-- Name: receipts id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.receipts ALTER COLUMN id SET DEFAULT nextval('public.receipts_id_seq'::regclass);


--
-- Name: recipe_items id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.recipe_items ALTER COLUMN id SET DEFAULT nextval('public.recipe_items_id_seq'::regclass);


--
-- Name: recipe_labor id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.recipe_labor ALTER COLUMN id SET DEFAULT nextval('public.recipe_labor_id_seq'::regclass);


--
-- Name: recipes id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.recipes ALTER COLUMN id SET DEFAULT nextval('public.recipes_id_seq'::regclass);


--
-- Name: roles id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.roles ALTER COLUMN id SET DEFAULT nextval('public.roles_id_seq'::regclass);


--
-- Name: sale_order_items id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.sale_order_items ALTER COLUMN id SET DEFAULT nextval('public.sale_order_items_id_seq'::regclass);


--
-- Name: sale_orders id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.sale_orders ALTER COLUMN id SET DEFAULT nextval('public.sale_orders_id_seq'::regclass);


--
-- Name: saleitems id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.saleitems ALTER COLUMN id SET DEFAULT nextval('public.saleitems_id_seq'::regclass);


--
-- Name: sales id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.sales ALTER COLUMN id SET DEFAULT nextval('public.sales_id_seq'::regclass);


--
-- Name: salespersons id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.salespersons ALTER COLUMN id SET DEFAULT nextval('public.salespersons_id_seq'::regclass);


--
-- Name: sizegrids id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sizegrids ALTER COLUMN id SET DEFAULT nextval('public.sizegrids_id_seq'::regclass);


--
-- Name: sizes id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.sizes ALTER COLUMN id SET DEFAULT nextval('public.sizes_id_seq'::regclass);


--
-- Name: stock_by_warehouse id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.stock_by_warehouse ALTER COLUMN id SET DEFAULT nextval('public.stock_by_warehouse_id_seq'::regclass);


--
-- Name: stock_reservations id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.stock_reservations ALTER COLUMN id SET DEFAULT nextval('public.stock_reservations_id_seq'::regclass);


--
-- Name: taxonomies id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.taxonomies ALTER COLUMN id SET DEFAULT nextval('public.taxonomies_id_seq'::regclass);


--
-- Name: user_devices id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.user_devices ALTER COLUMN id SET DEFAULT nextval('public.user_devices_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Name: variants id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.variants ALTER COLUMN id SET DEFAULT nextval('public.variants_id_seq'::regclass);


--
-- Name: warehouses id; Type: DEFAULT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.warehouses ALTER COLUMN id SET DEFAULT nextval('public.warehouses_id_seq'::regclass);


--
-- Data for Name: afip_config; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.afip_config (id, empresa_id, cuit, cert, key, environment, pto_vta, is_active, created_at, updated_at) FROM stdin;
1	1	20309741936	-----BEGIN CERTIFICATE-----\nMIIDSDCCAjCgAwIBAgIIDGM2f2UGqw8wDQYJKoZIhvcNAQENBQAwODEaMBgGA1UEAwwRQ29tcHV0\nYWRvcmVzIFRlc3QxDTALBgNVBAoMBEFGSVAxCzAJBgNVBAYTAkFSMB4XDTI2MDIyNDE3MzMzNVoX\nDTI4MDIyNDE3MzMzNVowLjERMA8GA1UEAwwIc2VuZGFjc3IxGTAXBgNVBAUTEENVSVQgMjAzMDk3\nNDE5MzYwggEiMA0GCSqGSIb3DQEBAQUAA4IBDwAwggEKAoIBAQDhCPXUzPDLWiqr5MAoKiNFQKbB\nqoeMOwqgU+jjMZ80LJr1M0UNjvgLNeuo+uIKQJynncCoQGkmaXgJQClfXvRzoiStKn8V8AhEM5tw\nXHVfrpmN3lscHaGXSOlqiZVOuYy2lJiVklq+LMKd6kJ89h/3wv3hB4oZg4DEfBggpvDS5p0kNbT8\nSKFcNOHKYm/7Wk266NulVNw3F0yi+QMnvqhVEL+Nk7iPWt1clUkaA4yEfPn4ZsXZQsu+vp6cGEVl\n1GFzTm15n/CnzKZjw7mH2OiNzQDeE35bT+BPFI77oPGUgEgGH1ciZ3DDsLqB9+I5XT77pRW+Ybps\n//ofb9Qd/WU1AgMBAAGjYDBeMAwGA1UdEwEB/wQCMAAwHwYDVR0jBBgwFoAUs7LT//3put7eja8R\nIZzWIH3yT28wHQYDVR0OBBYEFE7695L67cwzQoMnZKaclV2F1u0IMA4GA1UdDwEB/wQEAwIF4DAN\nBgkqhkiG9w0BAQ0FAAOCAQEAagvfTM11uVfsbeDaRCUH9VUPWkaU8uoEdmeQUubseXzaGrk1hLGe\nR22Zmap7/RIwZ0xrD9yPOO5QiS5SAWDnDnwwkq/bBTFix+KaTeouRphC871bypohjZRoA4oDSQXw\nn4ZImyx2RoxRNz/r7hojBRgMTNaSiIxNkr5v7JlsFLOKdb1CCKOsLUgPkKi0WqWjKY1wQHogEp/B\nVqLwpEQlYMNt4qlWmARoEYJP9cU3Z8l6wFvn5TJ5TUoVSCp94GVCv87v3R7yLT4tWCcCLpHAGWJ8\nwPfYDNHv/k/Oo2ZJ2ML4IG2WHr4JS3GJaN2+eWPN3Y9ZJ18yIAZZb2M5YlZ/fQ==\n-----END CERTIFICATE-----	-----BEGIN PRIVATE KEY-----\nMIIEuwIBADANBgkqhkiG9w0BAQEFAASCBKUwggShAgEAAoIBAQDhCPXUzPDLWiqr\n5MAoKiNFQKbBqoeMOwqgU+jjMZ80LJr1M0UNjvgLNeuo+uIKQJynncCoQGkmaXgJ\nQClfXvRzoiStKn8V8AhEM5twXHVfrpmN3lscHaGXSOlqiZVOuYy2lJiVklq+LMKd\n6kJ89h/3wv3hB4oZg4DEfBggpvDS5p0kNbT8SKFcNOHKYm/7Wk266NulVNw3F0yi\n+QMnvqhVEL+Nk7iPWt1clUkaA4yEfPn4ZsXZQsu+vp6cGEVl1GFzTm15n/CnzKZj\nw7mH2OiNzQDeE35bT+BPFI77oPGUgEgGH1ciZ3DDsLqB9+I5XT77pRW+Ybps//of\nb9Qd/WU1AgMBAAECggEAK/9x/RTCwaeT7z7O2St/8OLWl8ftL5w9lCJDxuPlUjCk\nbWuERUXeNmbo+AVxW3rNhjIgQGUzidiWKQzb6fMpTVB25kqIRXREUX1bl0jkg/wh\ntqyyWJlshiUxyewzfoxluC7udFQEnOkodfKe5ErE7k64D57HP/zHmOMAXqX1MO6b\nCVzvAHscwxcCeLN58/ajPL43AihKqBuvMwaMvbc9OG0yA/nmgY20bf5nc1Ok4s8U\nkE8tn5uTGLaBFtvSi7Box7mML6kinZfe4yUWU8cfapVmYAGSiiPegT+o8fV+vXx9\naqPM3vwo73yjYV2sUtIYStMS7QNIwvcuE+giqeulIQKBgQD1+IXxV/Za50wCilrE\nW3jScOIMGnwdE+GUF2rFeLm+2Z967/GJQKksYkGCWcr5MtUEj4budpcv7lrNdh5v\nwuw7aPnWa9Ka+Oj3MIwawHTuFo0A1SXekZK1sJK8kkcTd8GZTDIAZRNtRuM4abLl\n0YdgNMlsL529BUGgqxa3zWLXsQKBgQDqNegJnqpB7/l0Dxe13WyPlxOIQpY9kPKB\ncGY3w7zb+63LnCWTmkANL8YyYfp/JrO6kF4t8DyxCTAgHifq9rB6WUfV1WKaC+bN\nLZqL5DicOJmJWhf6hKI2RkbhVVpz+X9XXaZsZBoGwEpE7eITlM9D0mN5XeSXCcio\nXpjFpSiKxQKBgQCfMan++Z9IVkqrmkAEte8MxGKI0tthNmzZHA7On8QX8WF2f7Uj\nz+WuBCnB47uqbWvQ99OsorRXIT1DnR811kJucRLB5Cb6hf7BfXowFj+XmKDJ2SoZ\nUr5ROWa/BS1bPDbgsJ/sAX8BSs/kwwQ2GdY0PfXfPzIoFC7VfeXGL/e5AQJ/QAp9\naCP6ag00KIf388KX7Ktiq9+JNUxtAve4+4aKHZyz6PjJTZLf8LsfdqdT13C9tEXF\neso1zjK09hNI1vadStcezVmLnJOkiHXvzFCbKhxP3z7DT7z0neKZfwPXt96A82Ko\nHvtAIphxtmdVagVGp0Tf7k++MY57T46ON3zxmQKBgFx0iz37Uo3SrPPrtNVTuzpe\nrdFP4iKDIYAo/wFHVgYgHR16DqB5snN2Tayzh6QXhFomiTM/u1YWdsF7IDEdIEtY\nVU1bT3B2r/c+sY2Pr9txO5DIDTHgQug72M/R/XVqwvVrD9aEQapWGLRSktC488zX\n6E2ujrXtddhYtQwb7+IO\n-----END PRIVATE KEY-----	development	1	t	2026-03-01 15:12:05.631251	2026-03-01 15:14:18.001223
\.


--
-- Data for Name: approval_requests; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.approval_requests (id, empresa_id, request_id, approver_id, status, comments, created_at, updated_at) FROM stdin;
6	1	22	1	aprobado	\N	2026-03-29 09:17:11.10421	2026-03-29 09:17:52.272993
7	1	23	1	aprobado	ok	2026-03-29 10:00:04.010368	2026-03-29 10:09:45.821296
8	1	25	1	aprobado	ok adenalte controlar los bultos	2026-04-03 09:02:06.704409	2026-04-03 09:04:02.605257
12	1	27	3	pendiente	\N	2026-04-03 09:22:59.215129	2026-04-03 09:22:59.215129
11	1	27	1	aprobado	\N	2026-04-03 09:22:59.208906	2026-04-03 09:24:23.700415
13	1	28	1	aprobado	\N	2026-04-03 09:32:45.035143	2026-04-03 09:33:19.737303
15	1	29	3	pendiente	\N	2026-04-04 00:21:33.752034	2026-04-04 00:21:33.752034
14	1	29	1	aprobado	\N	2026-04-04 00:21:33.744855	2026-04-04 00:21:45.005337
17	1	30	3	pendiente	\N	2026-04-04 01:07:00.507057	2026-04-04 01:07:00.507057
19	1	31	3	pendiente	\N	2026-04-04 01:07:16.048491	2026-04-04 01:07:16.048491
16	1	30	1	aprobado	\N	2026-04-04 01:07:00.501957	2026-04-04 01:07:21.165407
18	1	31	1	aprobado	\N	2026-04-04 01:07:16.041403	2026-04-04 01:07:23.650788
21	1	32	3	pendiente	\N	2026-04-04 02:00:50.222122	2026-04-04 02:00:50.222122
20	1	32	1	aprobado	\N	2026-04-04 02:00:50.215729	2026-04-04 02:01:18.312821
23	1	33	3	pendiente	\N	2026-04-04 11:32:58.551055	2026-04-04 11:32:58.551055
22	1	33	1	aprobado	\N	2026-04-04 11:32:58.546094	2026-04-04 11:33:22.363421
\.


--
-- Data for Name: articles; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.articles (id, empresa_id, sku, name, description, brandid, familyid, subfamilyid, providerid, unidadmedidaid, temporadaid, anio, materialid, lineaid, grupoid, categoryid, clasificacionid, tipoid, sizegridid, paletaid, comportamiento, restringirdevolucion, ivaventasid, ivacomprasid, impuestointerno, codigoarba, nocomercializabledesde, imprimedespacho, observaciones, isstockable, isservice, iscombo, imageurl, createdat, type, production_cost, last_real_cost, markup, last_buy_cost, is_internal, pricing_base, cost_base, landed_cost_coefficient, is_ecommerce) FROM stdin;
9	1	BZO01	Buzo BRNX	BUZO BRONX LTD	19	47	\N	2	6	16	2026	48	10	13	26	21	22	2	3	Matrical	f	1	1	0.00	\N	\N	f	\N	t	f	f	data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wCEAAkGBw8PEA8PDw8PDw8PEBANDw0NDw8PDw8PFREWFhUVFRUYHSggGBolHRUVITEhJSkrLi4uFx8zODMsNygtLisBCgoKDg0OFRAQFS0dHx0rKy0tLS0tLSstKysrKy0rLSsrLS0tLS0tLS0rLS0tLS0rLS0tKy0rLS0tLS0tLS0rLf/AABEIAOEA4QMBEQACEQEDEQH/xAAbAAACAgMBAAAAAAAAAAAAAAAAAQIDBQYHBP/EAEQQAAIBAwAFCQQFCQgDAAAAAAABAgMEEQUSITFRBgcTQWFxgZGhIjKxwSNCUnLRFDNigpKissLwF0NTY3PD0uFUk7P/xAAaAQEBAAMBAQAAAAAAAAAAAAAAAQIDBAYF/8QAOBEBAAIBAQUDCwQCAAcAAAAAAAECAxEEBSExURITQSIyYXGBkaGxwdHwFUJS4SPxFCQzNENikv/aAAwDAQACEQMRAD8A6WFMACGgGAwGFMAAYDwAAMAAAGAAAAAAAAAAAAAgAIAADzoKYQAMBgMBhQAwGBq/LHljDR2rGNLp6rxOcNfUUKb628Pa+GN2013v2eDu2XYpzVm8zpEe1hKHOxbv37SrH/TqwqfFRJ3vobp3Z/HJHtjT7vbS50dHte1C5i+Dp038Jl72OjCd25Y5Wiff9kp86Gjktkbl9ipQ/wCY72OjH9Ny9Y98/Zj7vnZt0vobWrN/504Ul+7rE73pDZXdv8rx7I1+ejE1+X19cwmlGnb05rVTo66q468Tb2d6SMLZLO7Bu7DExbjOnXl7mwcneXaUOjvFNyikoV4R1nU7JR+12rf8cq5Orm2rdnldrF4+HT1NntOUllVxq3NOLf1ar6KWeGJ4NkXrPi+ffZM1OdJ9nH5MrFppNNNPc08p+Jk55gwAAAQAEAUBAAgACgKYQwABgMBgUXl5Sox1q1SFOPU5vGe5b2+4kzEc2ymO150rGrXL3l1bxyqUJ1X9p4pwfnl+hrnLHg+hj3Xlt50xHxn89rA6Q5a3NRNQlCgn/hrMv2pfLBhOWZduLduKvG3lNYuH0knOcnKcnmUpty1n15b3mt9GsaRpEcGEu9CPLdKccP6ksrHc9uTLVz2wzr5LxvRtdfVT7px+bLrDDusnQU9HV3vUYL9Kab/dyJmErjy2njXT2/bVkLbR0I7X7b7dkfL8TGbOquGI58Xu1sd/wMdW3QKbGpoeuwkw9mj9KV7d5oVp0n1qL9l98XsfijKLTHJpyYKZPPrr+e9uehecDdC8hjq6einjvlD5x8jbXL1fKz7r8cU+yfpP397eaFaFSMZwlGcJLWjOLTjJcU0bnyLVmszExpMJhAABAFAQgoCACgKeAhgCAYDAxvKHSqs7edZpOWyFOL3SqPd4LDb7EY2t2Y1dGy4JzZIp7/U5LpDSFWvN1Kk3OUt7fDguC7EcszM83qMWKuOvZrGkPG5sjZoi2wpZYElJhT1gEAgBIBgADwQ0GSjcubjTLp1vySb+jrZlTTfuVks4XBSSfilxNuK3HR8nemzRanexzjn6v6dLOh8ABAAgAACkEAFJQyBlABJAAHOuc6/zVpUE9lKHSS4a83s8opftHNmnjo+9unFpS1+vD3fnwaVB7DS+wGBEAKGgJAIBgIBgCIDIZIoMU43EqVSlODxOElOL4Si016pDUtSLVms8pd3ta8atOnVj7tSEake6UU18TtidXi71mlprPOOC0rEAAAAgABAVFDRAygRBIoaQHFOUt5091c1VtUqrUXxhH2YvyijivOsy9bsmPu8NK+j58WKoPK7m0YulYAgHgoEQMBIBgADCkBGTAKYVRWnmrFcAkzxdj5vrvpbGEW8ujOdB9yalH92cV4HVinWry+8sfY2i09eP57WyGxwEAAACAAAoqAaAYAQMo8em7voLavWW+nSnKP38Yj6tGNp0iZbcGPvMtadZcOjuaOJ7FGgtj7/kBYFAQAMKxWkL7WfRU205xbhVjJYlLPurvw1njg21p4y+XtW1zae6xzp2o4WieEz0+mvhOi/RF30tNZ9+Hsyzv7H4/iY5K9mW/YNo77FGvOOE/np+b3GDsADCosKiwJ00B4oba8uxsrXHnOoc11xsuqPB06y7cpxl8I+Zuwzzh8XfFONL+uPr9W9m98UAIAAChAAFYAQMoYDQGq85N1qWSgt9atCD+7FOb9Yx8zVmnSr6W6qdrPr/ABift9XK6fWcj0p0tz7/AJFE8AIIYUpRTTTWU1hp7mgTETGkqfyKlhLo4YTylqrY9m1eSMu1PVp/4bDpEdiOHLhCUKMItuMYxctsnGKTfe+skzM82dcVKzM1rETPPhzTIySQUBUWAmFTpIDxWu2vV7JNepZaq+dLdub251L+Mc/noVaXZlR6Rf8AzfmZ4p8pw70p2tnmf4zE/T6uqnU8yQAAgAAKEBAAQDAZA0BzrnTus1bein7lOVWS7Zywv4H5mjPPGIfe3Pj8m9+s6e7/AG0Ok9pzvtLKP1u9BFiRURYXQ0gp4IpNBEWigSAkkA2FQYDSAspogxeh5a0qkuMpPzeTOzRhnWJlsfJ646K7tp8K9JP7spasvRsVnS0MNrp28GSPRPw4u1s7HkAUIgAEAFCAggGAwAgkBxzlvddLfXLzmMJKjHsUIqLX7Sk/E5Mk62l6rd+PsbPT08ff/WjXqT2mt3rqC2z/AFfmGMro9RRHG0KaIoAAItFQASQCYVWwJJgSqz1YTl9mEpeSbEc2Np0iZYzk+vZZbc2rB5rLuLW1PD+BG3hMO2aF0grq3pV0sdJHLWc4mm1JeaZ21trGrx2fFOLJak+D2FaQAgEAAIoiAwABkFN/cKlSq1XsVKnOp+zFv5EmdI1Z46du9ax4zEOFXbbSk23J5cpPa22223xOKXs6xEcIeOlLb+BGUS9VJ7X3L5glZDegH1lIMimEJlEWAANEBIqqZMgFIKWkZYoVX+g157PmWvNqzTpSyjk/DFNPjtLbmxwxpjhk6u8jbHJ0rm1uNa0nD/CrSSX6MoqXx1jpwz5Lze9qaZ4nrH9NtNr5ZAIAKEQAEChgMBgYPlvcdHYXHGajSX600n6ZNeSdKy7d307W0U9HH3Q5Bc+6u45HqoYy3niTIV5vbR3vu+YZPRT3hJCCpAIAYESgAaICYHnmwpRYFWm5Ytp9rgv3kZU5ubap0xSv0LHFOC7I/Ak822kaUj1PZU3sMm6c2FfFW5p59+nCol9yTX+4bsM8ZfF3zTyaW6TMe/8A06GdD4JAACKEQBREAAYDA03nPuMW9CnnbUqueOKhDD9Zo05p4RD626Ka5LW6R8/9Ob193gcz0MMK3iYY66SyNu9vh+BGx6obn5BJNBTAAEwIsBFE0QKSA81QKjFgeXlJL6CMftVIryTM8fNx7bP+OI6yyujo4jExdWmkLJbwNi5B1tS+orqqRqU34wcl6xRsxT5T5+869rZ7ejSfjp9XVjqeXBQiBFCIAoiAwABgc45zrjWuKFP/AA6Ln4zm/lBHNmnjD0G6KaY7W6z8v9tMrbvA0vrwwd3slkQwvze+zlnyI2Q963LzB4mgpgIAAgwIgWIBtAUVIAULYwrw6fnl28OM8+sV8zZTlLj2rjbHXrLPWa2Iwdcm94RkeT9bo7u1nwr0k/uuSjL0bMqTpaHPtde1gvHon7uzM7XjwQIoQAAgIoBgMAA5Jy6r69/X4Q1Ka8IRz65OTLPlS9Tu2vZ2evp1n4sBU3Gp3wwt+ussMLrtGzy0uxiSk6su16bCM4MKAEAARYEALIgSQQ0grx3UcMKw+kpZr0Fwy/68jZXzZcWbjnxw2W23LuMHZIYRKE3FqS3xaku9bQlo7UaT4u6RlrJSW5pNdz2nc8RppwMBFCAQAAgABgNAcS05V17q5nv1ris13dI8emDht50vYbNXs4aR6I+TwzMXRDFXkSwxsp0Y8VYri8ehZa6zpbRnjFvMAAiAwIsCAE4lEyIaCqryOY54bPAENcuXm5pdz+DNkeZLiyT/AMzRtFu9i7jB2ybIhlHZ9AVuktLafW6FPPeopP1R2082Hjtpr2c149M/N7zJoIBAIAIEUADAUp6qcnuinJ+CyCI14OESm5Nye9vWfezge2iNOCMyMoY27RYSymwhmtB8NZ/usrDTjDNoxbQAmAgGAmBBgSiwLEEMKco5TXFYKNTm83UexP8AAz/Y4J47VHohtVtuRrd6bKhoDq/IWrrWFDO+Lqw8qsmvRo68Xmw8pvGNNpv7PlDPGxxEAgEQBQgGAAY3lNdqhZXlZ7qdtWls3/m3jHaSeUs8doreszyiYcVpVYzSlFpxe5o4ZiY4S9ljvW9YtWdYlKRGxjrssMbKtGfnV92T9AwjmzKI2gBMBICQEWBWwJRAsQEgGgNVuIat5VXDDXdL2jZPmw+fX/ubeiIbNav2Ua30FzQGI0npuMMxpYnPc574x/Fm+mKZ4y+Rtm8649a4uM9fCPu6ZzK3NSdhVjUy3G6qSjKW+UJwg8/ta5vjTlHg+Dki86Xv+7j63QDJrIBAIgChAMAA1jnMqRWjLmMpaiqulQ1uDlVj+BjaZiODfs1KXyRW86ROvy4fFwSM61nPD3N7vqTXFcGYeTkh01tn2DJp4T7p/tn7O9hWjmL2r3oP3o/1xOa1JrPF6DZtqx7RXWs8fGPGFF4SG+yrRX51/cl8UJYV5swiNpARYAgJgRkBWA4gXIIaCmBr+lY4u/vU6cvFOS+SNn7XHpptE+mI+rMQrRhDWm1GKW1swiJnhDpyZK46za86RDA6Q0rOu+jppqDeFFe/Pv7Ow6qY4rxl5zatvybRbu8caRPh4z+dPenTsadBKpcvMt8aEcNvv4/DvJN5twr72dNkxbNWMm0zrPhWPr+aet0XmW0tOtW0hTlsjqW9SnFbopSqRa/eiZ1rFeDi2nPfPbt2jhHCPQ6qZOZEAAQCKABgAGh88sJVLGlRg0pTuIz1X9dQhNtebT8DC1uzpLo2fZ5zzasc4jWPTxj6ONW9/qp0biLnT3NSzr0+4xtTXyqunDtk1icO0V7VfjH57+hXNlKlitRm5U98akN8V+kK3i3k2jiZtlvg0zYba18JjnHr/PW9NreyrRlrRw47NZbn4dTNOSkVng+tsW132ik9qvLx8JevRH5yX3H/ABIwl2U5ssYtxMCIDAkmBGQEAHEC5BDAYGG0xH6ei+NOS8pf9mf7XPaP80epiaNO4uptP6r1XnZTp8fH1OjWtIfAmm07ZlmJ8J9kfnveyd1Stk4UMTq7p12spcVH+vMkVm/G3Lo22z4tkiaYPKt42+35p11UWthUrZq1JasPelVqPeuzPx3GVrxXhDTh2PJtGuXJbSvjafH1fmjeuabSFOOkvyeisU5Wtdaz31KinSlnyixSs69qzHas+Kaxhwx5MTrr1nq7ObHCiyAAQCKABgAHLOfJ1MWDhnFN3FSTj70W+jSl3e95mEzGuk+Lfix5OzOWn7Zjl4elzaNzSuUo1sU6u6NZbpdj/ryNc1mnGvJ31z4driKZvJv4W6+v89WiqnG4tqiglnXeFHfCp+DLPZvGrXjrtOx5YpEa9qfZb89/sZOtTjBYjFRWW8R3Ze85tZnm9DGOtI0rGnqLQ7+kqfc/mRZTH5zLmLeUgIoBsAiwCQFYDgBeghoBoDGaaj9Jbvh0q89R/JmXhLTaP8lJ9f0ePS7rasIwzqT9lxgvac+Dxx+TNuLs8Zl87evf+TWnm24cOev9/fVVStKdulO49qb2woRw/GX9Y7zObTfhX3uSmzYtliL7Rxt4V+/5p63nq3Fe6lqpNrqpx2QiuL/FmURWkaue+baNtv2Yj2Ryj1/efY3fm10ere/t5N61STnBtbkpU5bF442muMnatHR25Ngrg2W8zxtw9nGOEO1m98QgEAAIoAGQAHN+c+rm5oQ+zQ1/2qkl/Ic+bnD0G56/47T1n5R/bmuktCqWZ0sRlvcN0Zd3B+gpl04Su2brrfW+LhPTwn7fJZoSNVQfSZxF4gpr2ljY9vDq8zHL2deDbuyuaMcxl5RPCJ5x1/PoneGuH0LqtCwk51JJPVjHEnh4WtJYy+rcyzyaccx29NWVy+zzZi6Qk+zz/wCgE0+C8wDbw8mgFl/Zfp+ID1ux+gEW+xgEXt6/EC7XXEGg10DRJTX9JhGL01V+koR27XJ+Grj5mUcpacltMlI9fyeyhlxwnh42Pfh8SQ3TrMTpOjCW2iatWcnWbSUmpTe2U2vs9nadM5a1jyXncW7s2bJM5p048Z8Z9XobBbUIU46sIqK+Pa31s55mZnWX3sWGmKvZpGkMtycqat5av/PpLwckvmWnnQ1bZXXBkj0S7KzseQIBAACKAgYABy3nHnm+x9mjSj6yl/Mc2bznpN0xpg9s/Rq5qfURkRWPvCw13btyK0KnofSNeS21vag/0Lb2k1+trrwN1a+RL4+XNptmKseHD/64fJreDS+2eABgJgIAATAikwLFkCSyBKK4gVUtF/lNS5m28WdlVuljc5qUVFPzk/A2VjyZcO037ObD6Z096u1ew1O96ioAPRo+erWoy+zVpy8ppljnDVnjXHaPRPydwZ2vGIsAAQCAAABgci5c1NbSFz2OnFeFKHzycmTzpep3dGmzU9vzlr8ma3eHuA8N0t74LJYYTGruljo6NDRkbbqhZyhPZvk6T134ycn4nZppXR5Ock22jt/+31ccTON65IKTAAEAsgDYQ0FSAkgJIDZ+QWjHWpaXfVVt1aRf6UqdVy8tam/E3Y66xZ8XeeXsZsM9J1+MfZpds9i7dpofaerJQ8gSjLDT4bfIMbRrGju8t53PEosBAACAQDAYHLucLQ06Nd3WspU7mfDDhNQS1Xx2LKffw282Wuk6vRbs2mL4+7041+PFqTT7DU+sMglmeSGgJXtzHZ9BRlCpXk9zjnKguLljHdkzx01lwbdtMYcc9Z4R9/Y7Q/idbyzw1NCWcvetLaX3qFJ/Ix7MdG6NoyxyvMe2Xlq8lNHy32lJfc1qf8LRO7r0bY27aI/8k/P5vJU5CaOe6lUj92tV/mbJ3VW2N57TH7vhDyVebmzfu1rqPYp0WvWnn1J3NWyN75o51rPv+6l821v1XNfxVJ/Incx1Z/rGX+EfH7l/Zrb/APk3HlS/4juY6p+sZf4R8fuUubWh1XNfxjTfyQ7mOq/rGT+EfFX/AGaQzsu5Y4OjHPnrE7n0so3xbT/p/FbHm3o9dzWz2Qpovcx1YzvjJ/CPinHm5tuu4uPDol/KO5jqfrGX+MfH7vdbchLCHvKtV7alVr+BRMoxVab702i3KYj1R99We0fYUbeHR0acacM6zjFb31tve3sW18DOIiOThyZL5J7V51lwzSVnKhXrUZJxdOpKOHwz7L7msNd5x2jSZh67Bki+Oto8YUOT6iN5bc9Xn+AGT0Ho2peVo28HGLmpNzllqMUst46+4yrXtTo59ozxgpN5jXR2xLCS4LB2PHmBFgIAAQDQDA1HnOp5tKb+zcQfnTqL5mrN5r6m6Z0zTHWJ+cOY4OZ6OBgDrHN3o7obKM371xJ3D7INJQXkk/1mdWONKvMbyy9vPMR+3h9/i2c2PnmAAMAAAGAAACAAAAA1fnB0TTrWlWtqR6ahFVIVEsS1E/bi31xxrPHE15K6w793Z7UzVrrwtw0ckicr1ELIoK3Pmytta5q1eqnR1f1pyWPSMvM3YY4vkb4vpirXrPy/26SdDzxAIBAIBANASAovbOlXh0danGpDKerNZWVufeSYiebPHktjntUnSWCrchtHy3U6lPO32K1T+ZswnFV213ptEeMT7I+mjzPm9sn/AHlz/wCyn/wJ3NWz9Xz9I90/dttKmoRjGKxGKUYpblFLCRtfMmdZmZTAAhgAUAMACAACgIQDCkEV3NGNSE6cvdqQlTl92SafxDKtprMWjwcv/s4v1uq2ff0tdf7Rz9zL0Eb3wdLe6Pu9FtzdXX95Xt4/6fS1PjGI7meqW3xijzazPr0j6y3DkzyejYRqJVHVlVcXKTioJaucYW37T6zbSnZfK2za52iYmY00ZozcZAIBAICKAkgDIDyAEDKGgGABTAADIBkB5AMhBkKAAAAAABAAQgBgRIpFQgACCIqSKgIGUMgYUIqGFNEQFUIAIGAABQAMAAAhBQAAJgBEIBMoRAihEH//2Q==	2026-03-07 14:22:57.850494	PT	0.00	0.00	40.00	20000.00	f	reposicion	Reposicion	1.0000	t
8	1	PNT0014	PANTALONES	PANTALON BROK	19	46	25	1	6	16	2026	9	11	14	26	24	22	1	1	Matrical	f	1	1	0.00	\N	\N	f	\N	t	f	f	https://tascani.vtexassets.com/arquivos/ids/180864-800-auto?v=638824004568230000&width=800&height=auto&aspect=true	2026-03-02 12:12:21.804736	PT	0.00	0.00	50.00	0.00	f	reposicion	Reposicion	1.0000	t
5	1	remokh	rem2oi	Remera Azul Lux	19	45	25	1	6	18	2026	48	12	13	26	24	22	1	1	Matrical	f	2	2	0.00	\N	2026-03-10	t	\N	t	f	f	https://acdn-us.mitiendanube.com/stores/003/588/275/products/natural-25-70d234501dce32fb7f17325539759347-1024-1024.webp	2026-03-01 15:16:24.429941	PT	11504.00	11504.00	41.00	10000.00	t	reposicion	Reposicion	1.0000	t
3	1	rem2	rem2	Remera Manga Larga	4	45	\N	1	6	16	2026	\N	\N	\N	\N	\N	\N	1	1	Matrical	f	2	2	0.00	\N	\N	f	\N	t	f	f	data:image/jpeg;base64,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	2026-03-01 15:15:04.419242	PT	3462.00	3462.00	30.00	30.00	f	reposicion	Reposicion	1.0000	t
2	1	rem	rem	Remera Longe	19	5	\N	1	6	16	2026	8	10	13	\N	\N	\N	1	1	Matrical	f	\N	\N	0.00	\N	\N	f	\N	t	f	f	https://acdn-us.mitiendanube.com/stores/002/959/362/products/espalda-02-60fa82591abd70f3b617125079873499-480-0.webp	2026-03-01 15:14:54.234868	PT	0.00	0.00	0.00	0.00	f	reposicion	Reposicion	1.0000	t
6	1	PNT001	PANTALON	PANTALON FREE	19	46	25	1	6	16	2026	9	11	14	26	24	22	1	1	Matrical	f	1	1	0.00	\N	\N	f	\N	t	f	f	data:image/jpeg;base64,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	2026-03-02 12:12:03.510288	PT	0.00	0.00	50.00	0.00	f	reposicion	Reposicion	1.0000	f
\.


--
-- Data for Name: cajas; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.cajas (id, empresa_id, nombre, tipo, saldo_actual, is_active, created_at, updated_at, pointsofsale_id, mp_store_id, mp_pos_id) FROM stdin;
2	2	Caja Principal	EFECTIVO	0.00	t	2026-03-01 01:08:51.749231	2026-03-01 01:08:51.749231	\N	\N	\N
4	3	Caja Principal	EFECTIVO	0.00	t	2026-03-01 19:00:36.90303	2026-03-01 19:00:36.90303	\N	\N	\N
6	1	Caja Test	EFECTIVO	407860.70	t	2026-03-28 08:56:56.401003	2026-03-28 08:56:56.401003	\N	\N	\N
1	1	Caja Principal	EFECTIVO	-40323369.43	t	2026-02-28 22:47:07.999663	2026-02-28 22:47:07.999663	\N	80768942	POSE1C1
\.


--
-- Data for Name: centros_costo; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.centros_costo (id, empresa_id, nombre, tipo, is_active, created_at) FROM stdin;
1	1	Ventas	INGRESO	t	2026-02-28 22:47:13.28216
2	1	Gastos Operativos	GASTO	t	2026-02-28 22:47:13.28216
3	1	Gastos Administrativos	GASTO	t	2026-02-28 22:47:13.28216
4	1	Impuestos	GASTO	t	2026-02-28 22:47:13.28216
5	1	Transferencia	TRANSFERENCIA	t	2026-02-28 22:47:13.28216
6	2	Ventas	INGRESO	t	2026-03-01 01:08:51.759216
7	2	Gastos Operativos	GASTO	t	2026-03-01 01:08:51.759216
8	2	Gastos Administrativos	GASTO	t	2026-03-01 01:08:51.759216
9	2	Impuestos	GASTO	t	2026-03-01 01:08:51.759216
10	2	Transferencia	TRANSFERENCIA	t	2026-03-01 01:08:51.759216
11	3	Ventas	INGRESO	t	2026-03-01 19:00:36.922641
12	3	Gastos Operativos	GASTO	t	2026-03-01 19:00:36.922641
13	3	Gastos Administrativos	GASTO	t	2026-03-01 19:00:36.922641
14	3	Impuestos	GASTO	t	2026-03-01 19:00:36.922641
15	3	Transferencia	TRANSFERENCIA	t	2026-03-01 19:00:36.922641
\.


--
-- Data for Name: colors; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.colors (id, empresa_id, paletaid, code, name, hexvalue) FROM stdin;
1	1	1	BLA	Blanco	#FFFFFF
2	1	1	NEG	Negro	#000000
3	1	1	ROJ	Rojo	#FF0000
4	1	1	VER	ver	#21c44a
5	1	2	GRI	Gris	#dbd6d6
6	1	2	WIN	Wine Lux	#b46e6e
7	1	3	FLU	fluor	#ffa8f8
8	1	2	VDR	VERDE C	#94f0ab
9	1	4	VRD	VERDE CLARO	#80ff9f
10	1	4	RDS	ROJO CLARO	#f35e5e
\.


--
-- Data for Name: company_settings; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.company_settings (id, empresa_id, clave, valor, updated_at) FROM stdin;
2	1	smtp_pass	twnq nqjw guar ahew	2026-03-28 21:06:53.727329
1	1	smtp_user	lsplacona@gmail.com	2026-03-28 21:06:53.723973
4	1	smtp_from	info@sendasoft.ar	2026-03-28 21:06:53.731783
3	1	smtp_port	587	2026-03-28 21:06:53.723047
5	1	smtp_host	smtp.gmail.com	2026-03-28 21:06:53.810655
6	1	payment_mode	FIFO	2026-03-28 21:06:53.810829
7	1	mp_access_token	APP_USR-6383519251078316-040413-c26b9da077cdbd3deb6109ac4ce2a80b-3313855134	2026-04-04 14:52:51.392185
8	1	mp_pos_id	POS-001	2026-04-04 14:52:51.403728
13	1	mp_mode	TEST	2026-04-04 15:04:22.935667
14	1	mp_access_token_test	APP_USR-6383519251078316-040413-c26b9da077cdbd3deb6109ac4ce2a80b-3313855134	2026-04-04 15:04:22.953611
15	1	mp_access_token_prod		2026-04-04 15:04:22.954436
9	1	mp_user_id	3313855134	2026-04-04 15:04:23.642333
\.


--
-- Data for Name: cuentas_corrientes; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.cuentas_corrientes (id, empresa_id, entidad_tipo, entidad_id, tipo, monto, concepto, sale_id, purchase_id, production_order_id, movimiento_id, created_at) FROM stdin;
1	1	CLIENTE	3	CARGO	7353.10	Saldo deudor por Venta FAC-001-00000023	85	\N	\N	\N	2026-03-25 17:07:07.219815
2	1	CLIENTE	3	CARGO	12505.00	Saldo deudor por Venta FAC-001-00000024	86	\N	\N	\N	2026-03-25 17:11:09.318285
3	1	CLIENTE	3	CARGO	10890.80	Saldo deudor por Venta FAC-001-00000025	87	\N	\N	\N	2026-03-25 17:16:18.666143
4	1	CLIENTE	3	CARGO	10890.80	Saldo deudor por Venta REC-001-00000009	88	\N	\N	\N	2026-03-25 17:16:41.907224
5	1	CLIENTE	3	CARGO	9653.10	Saldo deudor por Venta FAC-001-00000026	89	\N	\N	\N	2026-03-25 17:27:39.561244
6	1	PROVEEDOR	2	CARGO	60500.00	Factura de Compra 001-00999666	\N	36	\N	\N	2026-03-25 17:51:59.787017
7	1	PROVEEDOR	2	ABONO	20000.00	Pago de Factura 001-00999666	\N	36	\N	90	2026-03-25 17:52:56.878652
8	1	PROVEEDOR	2	ABONO	200000.00	Pago de Factura 001-008525	\N	35	\N	91	2026-03-25 18:01:44.637541
13	1	PROVEEDOR	5	CARGO	103334.00	Factura de Compra 001-3333333	\N	37	\N	\N	2026-03-25 18:30:00.67036
14	1	PROVEEDOR	5	ABONO	50000.00	Pago de Factura 001-3333333	\N	37	\N	92	2026-03-25 18:30:18.166141
15	1	PROVEEDOR	5	CARGO	15000.00	Mano de obra externa para OP #83 (50 uds de Receta #18)	\N	\N	83	\N	2026-03-25 18:36:59.844992
16	1	PROVEEDOR	5	CARGO	5000.00	Mano de obra externa para OP #83 (50 uds de Receta #16)	\N	\N	83	\N	2026-03-25 18:36:59.844992
17	1	PROVEEDOR	5	CARGO	206668.00	Factura de Compra 005-007474740	\N	38	\N	\N	2026-03-25 19:16:08.222676
18	1	PROVEEDOR	5	ABONO	200000.00	Pago de Factura 005-007474740	\N	38	\N	93	2026-03-25 19:16:26.794795
19	1	PROVEEDOR	5	CARGO	1800.00	Mano de obra externa para OP #84 (6 uds de Receta #18)	\N	\N	84	\N	2026-03-25 20:08:32.300709
20	1	PROVEEDOR	5	CARGO	500.00	Mano de obra externa para OP #85 (5 uds de Receta #11)	\N	\N	85	\N	2026-03-25 20:11:37.455513
21	1	PROVEEDOR	5	CARGO	100.00	Mano de obra externa para OP #88 (1 uds de Receta #11)	\N	\N	88	\N	2026-03-25 20:20:27.804913
22	1	PROVEEDOR	5	CARGO	200.00	Mano de obra externa para OP #93 (2 uds de Receta #11)	\N	\N	93	\N	2026-03-25 22:19:33.542675
23	1	CLIENTE	3	CARGO	49454.00	Saldo deudor por Venta FAC-001-00000027	90	\N	\N	\N	2026-03-25 23:05:53.389533
24	1	CLIENTE	3	ABONO	50000.00	Cobro de Saldo deudor	\N	\N	\N	95	2026-03-26 00:02:15.609801
25	1	PROVEEDOR	5	CARGO	100.00	Mano de obra externa para OP #96 (1 uds de Receta #11)	\N	\N	96	\N	2026-03-26 00:30:25.467912
27	1	PROVEEDOR	2	CARGO	6050000.00	Factura de Compra 001-005555	\N	40	\N	\N	2026-03-27 09:57:16.067338
28	1	PROVEEDOR	2	ABONO	2000000.00	Pago de Factura 001-005555	\N	40	\N	97	2026-03-27 09:57:50.064959
29	1	PROVEEDOR	2	ABONO	40500.00	Pago de Factura 001-00999666	\N	36	\N	98	2026-03-27 10:01:24.948577
30	1	CLIENTE	3	CARGO	23959.30	Saldo deudor por Venta FAC-001-00000028	92	\N	\N	\N	2026-03-27 10:04:03.453682
31	1	PROVEEDOR	5	CARGO	76472.00	Factura de Compra 0001-00077	\N	41	\N	\N	2026-03-27 12:55:13.236089
32	1	PROVEEDOR	5	CARGO	1033.34	Factura de Compra 001-00555555	\N	42	\N	\N	2026-03-28 08:13:17.679003
33	1	PROVEEDOR	5	ABONO	1033.34	Pago de Factura 001-00555555	\N	42	\N	103	2026-03-28 08:14:00.518666
34	1	PROVEEDOR	5	ABONO	80000.00	Pago de Factura 0001-00077	\N	41	\N	104	2026-03-28 08:14:25.495818
37	1	CLIENTE	13	CARGO	100.00	Venta Test	100	\N	\N	\N	2026-03-28 08:56:56.401003
38	1	CLIENTE	13	ABONO	100.00	Pago Test	100	\N	\N	\N	2026-03-28 08:56:56.401003
39	1	PROVEEDOR	2	ABONO	1000.00	Pago de Factura 001-005555	\N	40	\N	106	2026-03-28 11:11:23.240255
40	1	PROVEEDOR	2	ABONO	1000.00	Pago de Factura 001-005555	\N	40	\N	107	2026-03-28 11:12:41.687614
41	1	PROVEEDOR	2	ABONO	4048000.00	Pago de Factura 001-005555	\N	40	\N	108	2026-03-28 11:21:26.94865
42	1	PROVEEDOR	5	ABONO	1010.00	Pago de Factura 005-007474740	\N	38	\N	109	2026-03-28 11:22:20.684848
43	1	PROVEEDOR	5	ABONO	53334.00	Pago de Factura 001-3333333	\N	37	\N	110	2026-03-28 11:23:00.86645
44	1	PROVEEDOR	5	ABONO	33517.00	Pago masivo a Factura 01-000552	\N	26	\N	111	2026-03-28 14:28:07.516037
45	1	PROVEEDOR	5	ABONO	22941.60	Pago masivo a Factura 5-5555	\N	27	\N	112	2026-03-28 14:28:07.516037
46	1	PROVEEDOR	5	ABONO	5658.00	Pago masivo a Factura 005-007474740	\N	38	\N	113	2026-03-28 14:28:07.516037
47	1	PROVEEDOR	5	CARGO	100.00	Mano de obra externa para OP #99 (1 uds de Receta #11)	\N	\N	99	\N	2026-03-29 10:30:25.72529
48	1	PROVEEDOR	5	CARGO	100.00	Mano de obra externa para OP #102 (1 uds de Receta #11)	\N	\N	102	\N	2026-03-29 13:51:43.152788
49	1	PROVEEDOR	5	CARGO	100.00	Mano de obra externa para OP #105 (1 uds de Receta #11)	\N	\N	105	\N	2026-03-29 16:06:50.23336
53	1	CLIENTE	3	ABONO	30000.00	Recibo de Cobro por $30000	\N	\N	\N	\N	2026-04-03 10:38:43.13975
54	1	CLIENTE	3	ABONO	20000.00	Recibo de Cobro por $20000	\N	\N	\N	\N	2026-04-03 11:17:54.432952
55	1	CLIENTE	3	ABONO	100.00	Recibo de Cobro por $100	\N	\N	\N	\N	2026-04-03 11:36:49.238838
56	1	CLIENTE	3	ABONO	10000.00	Recibo de Cobro por $10000	\N	\N	\N	\N	2026-04-03 12:45:13.208943
57	1	CLIENTE	3	ABONO	7353.10	Asignación automática de historial a Factura 85	85	\N	\N	\N	2026-04-03 12:51:55.331894
58	1	CLIENTE	3	ABONO	12505.00	Asignación automática de historial a Factura 86	86	\N	\N	\N	2026-04-03 12:51:55.331894
59	1	CLIENTE	3	ABONO	10890.80	Asignación automática de historial a Factura 87	87	\N	\N	\N	2026-04-03 12:51:55.331894
60	1	CLIENTE	3	ABONO	10890.80	Asignación automática de historial a Factura 88	88	\N	\N	\N	2026-04-03 12:51:55.331894
61	1	CLIENTE	3	ABONO	9653.10	Asignación automática de historial a Factura 89	89	\N	\N	\N	2026-04-03 12:51:55.331894
62	1	CLIENTE	3	ABONO	49454.00	Asignación automática de historial a Factura 90	90	\N	\N	\N	2026-04-03 12:51:55.331894
63	1	CLIENTE	3	ABONO	9353.20	Asignación automática de historial a Factura 92	92	\N	\N	\N	2026-04-03 12:51:55.331894
65	1	CLIENTE	999	CARGO	1000.00	Factura 1	101	\N	\N	\N	2026-04-03 12:53:18.578196
66	1	CLIENTE	999	CARGO	1500.00	Factura 2	102	\N	\N	\N	2026-04-03 12:53:18.593821
67	1	CLIENTE	999	ABONO	500.00	Pago Parcial 1	101	\N	\N	\N	2026-04-03 12:53:18.595773
68	1	CLIENTE	3	ABONO	14606.10	Recibo de Cobro por $14606.1	\N	\N	\N	\N	2026-04-03 13:03:04.321421
69	1	PROVEEDOR	2	ABONO	90785.00	Pago de Factura 0002-0012121	\N	33	\N	126	2026-04-03 13:06:00.273084
70	1	PROVEEDOR	2	ABONO	10466500.00	Pago de Factura 001-009999	\N	34	\N	127	2026-04-03 13:06:08.347601
71	1	PROVEEDOR	2	ABONO	122210.00	Pago de Factura 001-002587	\N	30	\N	128	2026-04-03 13:06:17.596677
72	1	CLIENTE	3	CARGO	340552.34	Factura FAC-001-00000030	104	\N	\N	\N	2026-04-03 15:32:23.231353
73	1	CLIENTE	3	CARGO	69454.00	Factura FAC-001-00000031	105	\N	\N	\N	2026-04-03 15:32:23.352647
74	1	CLIENTE	3	ABONO	340552.34	Pago Ticket FAC-001-00000030	104	\N	\N	\N	2026-04-03 15:32:23.356234
75	1	CLIENTE	3	ABONO	69454.00	Pago Ticket FAC-001-00000031	105	\N	\N	\N	2026-04-03 15:32:23.358707
76	1	CLIENTE	3	CARGO	10890.80	Saldo deudor por Venta FAC-001-00000032	106	\N	\N	\N	2026-04-03 15:41:40.05608
79	1	CLIENTE	3	CARGO	13890.80	Saldo deudor por Venta FAC-001-00000034	108	\N	\N	\N	2026-04-03 16:52:23.32268
80	1	CLIENTE	3	CARGO	25410.00	Saldo deudor por Venta FAC-001-00000035	109	\N	\N	\N	2026-04-03 16:54:06.379762
81	1	CLIENTE	3	CARGO	29306.20	Saldo deudor por Venta REC-001-00000004	110	\N	\N	\N	2026-04-03 17:08:17.614736
82	1	CLIENTE	3	ABONO	179.40	Recibo de Cobro por $179.4	\N	\N	\N	\N	2026-04-03 17:23:56.025783
83	1	CLIENTE	3	CARGO	27781.60	Saldo deudor por Venta FAC-001-00000036	111	\N	\N	\N	2026-04-03 18:58:20.435532
84	1	CLIENTE	3	CARGO	43959.30	Saldo deudor por Venta FAC-001-00000037	112	\N	\N	\N	2026-04-03 18:59:47.775722
85	1	CLIENTE	3	ABONO	40959.30	Recibo de Cobro por $40959.3	\N	\N	\N	\N	2026-04-03 19:00:58.268732
86	1	CLIENTE	3	ABONO	0.10	Anticipo / Saldo a Favor	\N	\N	\N	\N	2026-04-03 21:09:46.775801
87	1	CLIENTE	3	ABONO	0.00	Pago Aplicado a FAC-001-00000037	112	\N	\N	\N	2026-04-03 21:09:46.775801
88	1	CLIENTE	3	CARGO	146531.00	Cargo por Venta FAC-001-00000038	113	\N	\N	\N	2026-04-03 21:10:31.398922
89	1	CLIENTE	3	ABONO	120000.00	Pago Aplicado a FAC-001-00000038	113	\N	\N	\N	2026-04-03 21:11:55.126035
91	1	CLIENTE	3	CARGO	146531.00	Cargo por Venta FAC-001-00000039	114	\N	\N	\N	2026-04-03 21:20:08.275688
93	1	CLIENTE	3	ABONO	148830.00	Anticipo / Saldo a Favor	\N	\N	\N	\N	2026-04-03 21:21:22.906829
95	1	CLIENTE	3	ABONO	10000.00	Anticipo / Saldo a Favor	\N	\N	\N	\N	2026-04-03 21:43:23.163215
96	1	CLIENTE	3	ABONO	10000.00	Pago Aplicado a FAC-001-00000039	114	\N	\N	\N	2026-04-03 22:23:56.033912
97	1	CLIENTE	3	ABONO	4231.90	Pago Aplicado a FAC-001-00000039	114	\N	\N	\N	2026-04-03 22:24:27.460257
102	1	PROVEEDOR	2	CARGO	1756920.00	Factura de Compra 011-55555	\N	48	\N	\N	2026-04-03 22:55:21.265633
109	1	PROVEEDOR	5	CARGO	92238.30	Factura de Compra 0002-00585545	\N	49	\N	\N	2026-04-03 23:50:59.010261
110	1	PROVEEDOR	5	CARGO	204974.00	Factura de Compra 001-998887	\N	50	\N	\N	2026-04-03 23:56:24.794488
133	1	PROVEEDOR	5	ABONO	26.00	Anticipo / Saldo a Favor generado	\N	\N	\N	\N	2026-04-04 00:16:45.395137
134	1	PROVEEDOR	5	ABONO	204974.00	Pago Aplicado a OP 001-998887	\N	50	\N	\N	2026-04-04 00:16:45.395137
135	1	PROVEEDOR	5	ABONO	1.00	Anticipo / Saldo a Favor generado	\N	\N	\N	\N	2026-04-04 00:20:45.800797
136	1	PROVEEDOR	5	ABONO	92238.30	Pago Aplicado a OP 0002-00585545	\N	49	\N	\N	2026-04-04 00:20:45.800797
137	1	PROVEEDOR	5	CARGO	737906.40	Factura de Compra 001-000858	\N	51	\N	\N	2026-04-04 00:23:25.01457
138	1	PROVEEDOR	11	CARGO	7549807.34	Factura de Compra 001-002020001	\N	52	\N	\N	2026-04-04 00:43:42.480979
139	1	PROVEEDOR	5	CARGO	1853550.60	Factura de Compra 00012-0212	\N	53	\N	\N	2026-04-04 01:11:39.338696
140	1	PROVEEDOR	5	ABONO	146449.40	Pago Aplicado a OP 001-000858	\N	51	\N	\N	2026-04-04 01:19:30.190748
141	1	PROVEEDOR	5	ABONO	1853550.60	Pago Aplicado a OP 00012-0212	\N	53	\N	\N	2026-04-04 01:19:30.190748
142	1	PROVEEDOR	11	ABONO	7549807.34	Pago Aplicado a OP 001-002020001	\N	52	\N	\N	2026-04-04 01:20:20.444516
143	1	PROVEEDOR	5	ABONO	591457.00	Pago Aplicado a OP 001-000858	\N	51	\N	\N	2026-04-04 01:21:20.442799
144	1	PROVEEDOR	2	CARGO	1756920.00	Aplicación de Saldo a Favor a OP	\N	\N	\N	\N	2026-04-04 01:21:40.042602
145	1	PROVEEDOR	2	ABONO	1756920.00	Pago Aplicado a OP 011-55555	\N	48	\N	\N	2026-04-04 01:21:40.042602
146	1	CLIENTE	3	CARGO	5861240.00	Cargo por Venta FAC-001-00000040	115	\N	\N	\N	2026-04-04 01:24:55.875907
147	1	CLIENTE	3	CARGO	1270500.00	Cargo por Venta FAC-001-00000041	116	\N	\N	\N	2026-04-04 01:28:18.987081
148	1	CLIENTE	3	ABONO	5861240.00	Pago Aplicado a FAC-001-00000040	115	\N	\N	\N	2026-04-04 01:32:34.092371
149	1	CLIENTE	3	ABONO	138760.00	Pago Aplicado a FAC-001-00000041	116	\N	\N	\N	2026-04-04 01:32:34.092371
150	1	CLIENTE	3	ABONO	1131740.00	Pago Aplicado a FAC-001-00000041	116	\N	\N	\N	2026-04-04 01:35:38.504053
151	1	CLIENTE	3	CARGO	127050.00	Cargo por Venta FAC-001-00000042	117	\N	\N	\N	2026-04-04 01:37:34.040423
152	1	CLIENTE	3	CARGO	101640.00	Cargo por Venta FAC-001-00000043	118	\N	\N	\N	2026-04-04 01:48:47.35084
153	1	CLIENTE	3	CARGO	169400.00	Cargo por Venta FAC-001-00000044	119	\N	\N	\N	2026-04-04 01:55:56.87869
154	1	PROVEEDOR	5	CARGO	2723226.00	Factura de Compra 001-8980002	\N	54	\N	\N	2026-04-04 02:03:27.530493
155	1	CLIENTE	3	CARGO	14653.10	Cargo por Venta FAC-001-00000045	120	\N	\N	\N	2026-04-04 02:06:24.792702
156	1	CLIENTE	3	CARGO	67760.00	Cargo por Venta FAC-001-00000046	122	\N	\N	\N	2026-04-04 02:11:55.195302
157	1	CLIENTE	3	ABONO	19496.90	Anticipo / Saldo a Favor	\N	\N	\N	\N	2026-04-04 02:17:40.914307
158	1	CLIENTE	3	ABONO	127050.00	Pago Aplicado a FAC-001-00000042	117	\N	\N	\N	2026-04-04 02:17:40.914307
159	1	CLIENTE	3	ABONO	101640.00	Pago Aplicado a FAC-001-00000043	118	\N	\N	\N	2026-04-04 02:17:40.914307
160	1	CLIENTE	3	ABONO	169400.00	Pago Aplicado a FAC-001-00000044	119	\N	\N	\N	2026-04-04 02:17:40.914307
161	1	CLIENTE	3	ABONO	14653.10	Pago Aplicado a FAC-001-00000045	120	\N	\N	\N	2026-04-04 02:17:40.914307
162	1	CLIENTE	3	ABONO	67760.00	Pago Aplicado a FAC-001-00000046	122	\N	\N	\N	2026-04-04 02:17:40.914307
163	1	CLIENTE	3	CARGO	67760.00	Cargo por Venta FAC-001-00000047	124	\N	\N	\N	2026-04-04 02:21:36.878295
164	1	CLIENTE	3	CARGO	14653.10	Cargo por Venta FAC-001-00000048	125	\N	\N	\N	2026-04-04 02:30:07.533376
165	1	CLIENTE	3	CARGO	33880.00	Cargo por Venta FAC-001-00000049	126	\N	\N	\N	2026-04-04 10:23:30.072549
166	1	PROVEEDOR	5	CARGO	37013.60	Aplicación de Saldo a Favor a OP	\N	\N	\N	\N	2026-04-04 11:19:59.880492
167	1	PROVEEDOR	5	ABONO	2723226.00	Pago Aplicado a OP 001-8980002	\N	54	\N	\N	2026-04-04 11:19:59.880492
168	1	CLIENTE	3	ABONO	1736.90	Anticipo / Saldo a Favor	\N	\N	\N	\N	2026-04-04 11:22:31.332891
169	1	CLIENTE	3	ABONO	48263.10	Pago Aplicado a FAC-001-00000047	124	\N	\N	\N	2026-04-04 11:22:31.332891
170	1	PROVEEDOR	2	CARGO	111271.60	Factura de Compra 0004-0096	\N	55	\N	\N	2026-04-04 11:35:53.985272
171	1	PROVEEDOR	2	CARGO	111271.60	Aplicación de Saldo a Favor a OP	\N	\N	\N	\N	2026-04-04 11:36:37.90508
172	1	PROVEEDOR	2	ABONO	111271.60	Pago Aplicado a OP 0004-0096	\N	55	\N	\N	2026-04-04 11:36:37.90508
173	1	CLIENTE	3	ABONO	20328.00	Cobro (Ticket) de Venta FAC-001-00000050	127	\N	\N	171	2026-04-04 11:58:08.147594
174	1	CLIENTE	3	CARGO	20328.00	Cargo por Venta FAC-001-00000050	127	\N	\N	\N	2026-04-04 11:58:08.147594
175	1	CLIENTE	3	ABONO	10000.00	Pago Aplicado a FAC-001-00000048	125	\N	\N	\N	2026-04-04 12:14:01.384322
176	1	CLIENTE	3	ABONO	20328.00	Cobro (Ticket) de Venta REC-001-00000005	128	\N	\N	173	2026-04-04 16:04:54.794281
177	1	CLIENTE	3	CARGO	20328.00	Cargo por Venta REC-001-00000005	128	\N	\N	\N	2026-04-04 16:04:54.794281
\.


--
-- Data for Name: curvas_talles; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.curvas_talles (id, empresa_id, nombre) FROM stdin;
1	1	Standard Adulto
2	1	Standard Niños
3	1	JEAN
4	1	fgfgf
5	1	STD DIEGO
\.


--
-- Data for Name: customers; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.customers (id, empresa_id, taxid, name, address, email, phone, legalname, ivacondition, accountbalance, city, state, zip_code, notes, is_web_user, password_hash) FROM stdin;
4	1	20343715421	ROMAGNOLI ALEJANDRO RUBEN	\N	\N	\N	ROMAGNOLI ALEJANDRO RUBEN	Exento	0.00	\N	\N	\N	\N	f	\N
5	1	28123456	Matías Fernández	\N	\N	\N	Matías Fernández	Consumidor Final	0.00	\N	\N	\N	\N	f	\N
6	1	28132026	Consumidor Final	\N	\N	\N	CONSUMIDOR FINAL	Consumidor Final	0.00	\N	\N	\N	\N	f	\N
7	1	20-11111111-2	Consumidor Final	\N	dplacona@outlook.es	\N	CONSUMIDOR FINAL	Consumidor Final	0.00	\N	\N	\N	\N	f	\N
2	1	20411994717	Luis Perez	Corbeta Cefiro 1473	lplacona@speedy.com	1145654566	Luis Perez	Monotributo	0.00	Pilar	Bs As	1629	Cliente Prueba 2	f	\N
9	1	14421714	Leandro Bachira	Corbeta Cefiro	lsplacona@gmail.com	0111550228311	Sistemas Tecno	Consumidor Final	0.00	Pilar	\N	\N	sasas	f	\N
1	1	14421713	Leandro Bachira	Corbeta Cefiro	lsplacona@gmail.com		Sistemas Tecno	Consumidor Final	0.00	Pilar				f	\N
13	1	30999999999	Cliente Test	\N	\N	\N	\N	\N	0.00	\N	\N	\N	\N	f	\N
3	1	30500010912	BANCO DE LA NACION ARGENTINA	Ciudad Autonoma Buenos Aires	lplacona+cliente@bedtime.com.ar	0111550228311	BANCO DE LA NACION ARGENTINA	Responsable Inscripto	0.00	PIlar	Provincia de Buenos Aires	\N	\N	f	\N
14	1	0	lean	\N	lplacona+usr@bedtime.com.ar	000	\N	Consumidor Final	0.00	\N	\N	\N	\N	t	$2b$10$jlDAiXj9VNHITTQaztbdD.QT1V533LncETXoQCTm8klz70qbb3Niu
15	1	W1775340244272	Bob	\N	bob@bob.com	00000000	\N	Consumidor Final	0.00	\N	\N	\N	\N	t	$2b$10$xvp.Tzqzcr.wet5Fp1XA3.wZcfgLPi1fqdB0YXASql5fxQdWdocgO
16	1	W1775341500958	leandro udr	\N	lplacona+sr@bedtime.com.ar	000	\N	Consumidor Final	0.00	\N	\N	\N	\N	t	$2b$10$XN6WcS1KSVLMIxnSK.oGv.5vSvyZGlQyw9IbSQBhn8OQiVtrRbX5O
17	1	W1775354685768	leandro placona	\N	lsplacona+bt@bedtime.com.ar	000	\N	Consumidor Final	0.00	\N	\N	\N	\N	t	$2b$10$CjfO6tKbSuFu0QP4LU04Q.D3JP.PFHiy94RpqHNdW8Xwem1MHn.Y.
18	1	W1775356279528	leandro	\N	lsplacona+5@bedtime.com.ar	000	\N	Consumidor Final	0.00	\N	\N	\N	\N	t	$2b$10$so0wMSvRSLpg30FUhTUvS.Ub7qbUCjzgzAP7uFveKtHjFnuqc5NT.
19	1	30601546583	leandro placona 3	corbeta cefiro 1473	lsplacona+44@bedtime.com.ar	11-8588585	\N	Consumidor Final	0.00	\N	\N	\N	\N	t	$2b$10$27XfPCm76Aty62LAa8RJc.M/WReZvHhwtNZvnMirH7qyqh/Kvn1wy
\.


--
-- Data for Name: customertickets; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.customertickets (id, empresa_id, customerid, createdbyid, title, description, type, status, priority, duedate, createdat, updatedat) FROM stdin;
2	1	1	2	Contactar	Preguntar si viene mañana	Reminder	Completed	Medium	\N	2026-03-01 18:49:13.159736	2026-03-01 19:25:12.149991
3	1	1	1	Contactar a Sabri	Contactar	Task	Completed	Medium	\N	2026-03-03 20:49:35.277658	2026-03-04 22:46:57.378479
4	1	1	1	Contactar Viernes	Para contacto	Task	Completed	Medium	\N	2026-03-04 22:46:54.452142	2026-03-04 22:46:59.393508
1	1	1	1	Llamar Lunes	Volver a llamar, el cliente no se decidia	Task	Completed	Medium	\N	2026-03-01 18:32:48.291882	2026-03-21 14:41:21.404332
\.


--
-- Data for Name: dailycash; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.dailycash (id, empresa_id, openedat, closedat, userid, openingbalance, closingbalance) FROM stdin;
1	1	2026-03-01 15:06:26.367147	\N	1	0.00	\N
2	3	2026-03-01 19:23:04.380081	\N	1	0.00	\N
3	2	2026-03-01 19:23:04.380081	\N	1	0.00	\N
6	1	2026-03-28 08:56:56.401003	\N	1	0.00	\N
\.


--
-- Data for Name: ecommerce_settings; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.ecommerce_settings (empresa_id, store_slug, primary_color, logo_url, has_shipping, shipping_cost, has_pickup, is_active, theme, figma_token, landing_data, contact_data) FROM stdin;
1	TalleColor	#000000	https://img.freepik.com/vector-premium/plantilla-diseno-logotipo-cloud-shop_145155-211.jpg?semt=ais_incoming&w=740&q=80	t	1500.00	t	t	classic-fashion	\N	{"hero_type": "carousel", "hero_title": "Talle&Color", "hero_images": ["https://dynamic-media-cdn.tripadvisor.com/media/photo-o/09/52/9e/3c/modda.jpg?w=900&h=500&s=1", "https://media.ambito.com/p/6f5d891ba726a94d0a32b461085e5a84/adjuntos/239/imagenes/038/124/0038124118/1200x675/smart/ropa-indumentariajpg.jpg", "https://st.depositphotos.com/1003633/2284/i/450/depositphotos_22848360-stock-photo-fashion-clothes-hang-on-a.jpg"], "logo_height": 75, "show_search": true, "show_filters": true, "catalog_title": "Lista de Artículos", "hero_subtitle": "Los mejores productos del mercado", "hero_image_url": "https://dynamic-media-cdn.tripadvisor.com/media/photo-o/09/52/9e/3c/modda.jpg?w=900&h=500&s=1", "items_per_page": 15, "hero_title_font": "var(--font-title)", "background_color": "#ededed", "hero_button_text": "Productos", "hero_title_color": "#f5fe7c", "custom_categories": ["Indumentaria", "Accesorios", "Ofertas"], "hero_subtitle_font": "'Space Grotesk', sans-serif", "hero_subtitle_color": "#e8e8e8", "show_stock_quantity": true}	{"email": "info@tallecolor.com", "phone": "+54 9 11 50223222", "address": "Av, Libertador 1425", "enabled": true, "image_url": "https://dynamic-media-cdn.tripadvisor.com/media/photo-o/09/52/9e/3c/modda.jpg?w=900&h=500&s=1", "description": "Estamos para ayudarte!"}
\.


--
-- Data for Name: empresas; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.empresas (id, uuid, name, razon_social, cuit, address, phone, email, logo_url, is_active, created_at, updated_at, condicion_iva, iibb, inicio_actividades, licence_type, licence_price, max_users, next_billing_date, grace_period_days, is_blocked_by_licence, max_devices_per_user) FROM stdin;
1	b5d5fad8-ea3b-4554-afc3-533b70d01d94	TalleColor	TalleColor S.R.L.	20309741936	Av. Juárez 2411, San Justo	+54 91152553344	info@sendasoft.ar	https://images-platform.99static.com/Zvf1VhmUTyJojG24r-J60ZGR1H4=/442x2929:922x3409/500x500/top/smart/99designs-contests-attachments/132/132865/attachment_132865641	t	2026-03-01 15:06:26.26764	2026-04-05 09:34:09.465211	Monotributista	12345667	2025-02-03	fixed	0	5	\N	10	f	1
3	5e0541dc-0293-4638-91c0-13f35c225118	ROPAFAST	RPA FAST SA	20309741965	Lugano 45	1155511511	lsplacona+rofat@bedtime.com.ar	https://static.vecteezy.com/system/resources/thumbnails/047/656/219/small/abstract-logo-design-for-any-corporate-brand-business-company-vector.jpg	t	2026-03-01 19:00:36.894058	2026-04-05 09:38:11.616936	Responsable Inscripto		\N	fixed	50000	3	\N	10	f	1
2	55b403a0-7455-4e72-95f8-227168d2ca7e	MONSA	MOS SA	2030874545	Fasto 55	115534334	lsplacona+monsa@bedtime.com.ar		t	2026-03-01 19:00:28.336368	2026-04-05 09:38:26.718202			\N	fixed	0	1	\N	10	f	1
\.


--
-- Data for Name: inboundshipmentitems; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.inboundshipmentitems (id, empresa_id, shipmentid, variantid, quantity, costprice) FROM stdin;
1	1	1	2	25.00	40.00
2	1	2	26	188.00	12.00
3	1	3	110	16.00	10.00
4	1	3	31	177.00	10.00
5	1	4	106	3.00	0.00
6	1	5	115	177.00	20.00
7	1	5	111	13.00	20.00
8	1	6	278	20.00	50.00
9	1	6	279	15.00	40.00
10	1	6	280	18.00	30.00
\.


--
-- Data for Name: inboundshipments; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.inboundshipments (id, empresa_id, docnumber, providerid, date, status, observations, createdby, createdat) FROM stdin;
1	1		1	2026-03-01 15:25:10.578177	Confirmed		1	2026-03-01 15:25:10.578177
2	1		1	2026-03-01 15:37:29.192455	Confirmed		1	2026-03-01 15:37:29.192455
3	1		1	2026-03-02 14:57:43.622756	Confirmed		1	2026-03-02 14:57:43.622756
4	1		1	2026-03-04 22:51:53.083093	Confirmed		1	2026-03-04 22:51:53.083093
5	1		1	2026-03-04 22:56:42.418912	Confirmed		1	2026-03-04 22:56:42.418912
6	1	01-022515	1	2026-03-07 14:24:58.199589	Confirmed		1	2026-03-07 14:24:58.199589
\.


--
-- Data for Name: inputs; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.inputs (id, empresa_id, name, unit, stockquantity, minstock, cost, notes, createdat, allow_negative_stock, type, stock_reserved, sku, warehouse_id, conversion_cost, provider_id, last_buy_date, labor_cost, product_type) FROM stdin;
6	1	DORSO-LOGO-SE	Unidades	44.000	5.000	954.00	\N	2026-03-14 21:45:11.122562	f	SE	0.000	SE-DB16	4	0.000000	\N	\N	2.0000	MATERIA_PRIMA
4	1	DOR REM B14	Unidades	1.000	5.000	8364.00	\N	2026-03-11 19:57:05.375346	f	SE	0.000	SE-DB14	4	0.000000	\N	\N	1600.0000	MATERIA_PRIMA
3	1	FTE REM B14	Unidades	1.000	0.000	2740.00	\N	2026-03-11 00:03:52.619984	f	SE	0.000	SE-FB14	4	0.000000	\N	\N	400.0000	MATERIA_PRIMA
1	1	Tela Roja BK1	Metros	244.000	5.000	1500.00	\N	2026-03-09 00:23:50.470479	t	MP	0.000	MP122	1	0.000000	5	2026-04-04 02:01:57.572589	0.0000	MATERIA_PRIMA
2	1	Hilo Rojo BK1	Metros	96.000	10.000	1600.00	\N	2026-03-09 00:24:25.189279	t	MP	0.000	MP121	1	0.000000	5	2026-04-04 02:01:57.572589	0.0000	MATERIA_PRIMA
5	1	FRENTE-LOGO-SE	Unidades	54.000	5.000	7600.00	\N	2026-03-14 20:55:39.621495	f	SE	0.000	SE-DB15	4	0.000000	\N	2026-04-04 11:35:16.35394	10.0000	MATERIA_PRIMA
7	1	SEMITEST	Unidades	0.000	10.000	0.00	\N	2026-03-25 18:20:05.682762	t	SE	0.000	SE-TESTXXXX	4	0.000000	\N	\N	0.0000	MATERIA_PRIMA
\.


--
-- Data for Name: ivaconditions; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.ivaconditions (id, name, description, active, empresa_id) FROM stdin;
1	Responsable Inscripto	Responsable Inscripto ante IVA	t	1
2	Monotributista	Monotributista	t	1
3	Exento	Exento de IVA	t	1
4	No Responsable	No responsable frente al IVA	t	1
\.


--
-- Data for Name: ivasettlements; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.ivasettlements (id, empresa_id, year, month, totaldebito, totalcredito, saldoanterior, saldoresultado, isclosed, closed_at) FROM stdin;
\.


--
-- Data for Name: label_print_history; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.label_print_history (id, empresa_id, source_type, source_id, article_id, variant_id, serial_number, sku, product_name, quantity, printed_at, printed_by) FROM stdin;
1	1	inventory	\N	9	279	LBL-1-1774802437208-IJRAM2HZN	BZO01-FLU-NS	Buzo BRNX - fluor / NS	1	2026-03-29 13:40:37.209055	1
2	1	inventory	\N	9	279	LBL-1-1774802437215-Z8MXUUQ0L	BZO01-FLU-NS	Buzo BRNX - fluor / NS	1	2026-03-29 13:40:37.216505	1
3	1	inventory	\N	9	279	LBL-1-1774802437216-LO02XG5BD	BZO01-FLU-NS	Buzo BRNX - fluor / NS	1	2026-03-29 13:40:37.217725	1
4	1	inventory	\N	9	279	LBL-1-1774802961386-91PNXGM0T	BZO01-FLU-NS	Buzo BRNX - fluor / NS	1	2026-03-29 13:49:21.422093	1
5	1	inventory	\N	9	279	LBL-1-1774802961435-6DZ5K0Y3W	BZO01-FLU-NS	Buzo BRNX - fluor / NS	1	2026-03-29 13:49:21.435988	1
6	1	inventory	\N	9	279	LBL-1-1774802992271-4GVYV49TO	BZO01-FLU-NS	Buzo BRNX - fluor / NS	1	2026-03-29 13:49:52.3053	1
7	1	production_order	101	5	41	LBL-1-1774803683617-R0CEHIAND	remokh-VER-L	rem2oi	1	2026-03-29 14:01:23.617964	1
8	1	inventory	\N	9	279	A1000000	BZO01-FLU-NS	Buzo BRNX - fluor / NS	1	2026-03-29 14:21:01.556619	1
9	1	inventory	\N	9	279	A1000001	BZO01-FLU-NS	Buzo BRNX - fluor / NS	1	2026-03-29 14:31:45.703573	1
10	1	inventory	\N	9	279	A1000002	BZO01-FLU-NS	Buzo BRNX - fluor / NS	1	2026-03-29 14:31:45.707706	1
11	1	inventory	\N	3	256	A1000003	rem2-ROJ-XXL	rem2 - Rojo / XXL	1	2026-03-29 14:41:33.535137	1
12	1	inventory	\N	9	279	A1000004	BZO01-FLU-NS	Buzo BRNX - fluor / NS	1	2026-03-29 15:53:46.979465	1
13	1	production_order	106	\N	\N	A1000005	SE-FB14	FTE REM B14	1	2026-03-29 16:00:04.674167	1
14	1	production_order	105	\N	\N	A1000006	SE-DB14	DOR REM B14	1	2026-03-29 16:06:54.337417	1
15	1	production_order	107	5	41	A1000007	remokh-VER-L	rem2oi	1	2026-04-02 23:50:04.813822	1
16	1	remito	21	\N	\N	A1000008	\N	\N	1	2026-04-03 09:35:56.9258	1
17	1	remito	21	\N	\N	A1000009	\N	\N	1	2026-04-03 09:35:56.9258	1
18	1	remito	21	\N	\N	A1000010	\N	\N	1	2026-04-03 09:35:56.9258	1
19	1	remito	21	\N	\N	A1000011	\N	\N	1	2026-04-03 09:35:56.9258	1
20	1	remito	21	\N	\N	A1000012	\N	\N	1	2026-04-03 09:35:56.9258	1
21	1	remito	21	\N	\N	A1000013	\N	\N	1	2026-04-03 09:35:56.9258	1
22	1	remito	21	\N	\N	A1000014	\N	\N	1	2026-04-03 09:35:56.9258	1
23	1	remito	21	\N	\N	A1000015	\N	\N	1	2026-04-03 09:35:56.9258	1
24	1	remito	21	\N	\N	A1000016	\N	\N	1	2026-04-03 09:35:56.9258	1
25	1	remito	21	\N	\N	A1000017	\N	\N	1	2026-04-03 09:35:56.9258	1
26	1	remito	21	\N	\N	A1000018	\N	\N	1	2026-04-03 09:35:56.9258	1
27	1	remito	21	\N	\N	A1000019	\N	\N	1	2026-04-03 09:35:56.9258	1
28	1	remito	21	\N	\N	A1000020	\N	\N	1	2026-04-03 09:35:56.9258	1
29	1	remito	21	\N	\N	A1000021	\N	\N	1	2026-04-03 09:35:56.9258	1
30	1	remito	21	\N	\N	A1000022	\N	\N	1	2026-04-03 09:35:56.9258	1
31	1	remito	21	\N	\N	A1000023	\N	\N	1	2026-04-03 09:35:56.9258	1
32	1	remito	21	\N	\N	A1000024	\N	\N	1	2026-04-03 09:35:56.9258	1
33	1	remito	21	\N	\N	A1000025	\N	\N	1	2026-04-03 09:35:56.9258	1
34	1	remito	21	\N	\N	A1000026	\N	\N	1	2026-04-03 09:35:56.9258	1
35	1	remito	21	\N	\N	A1000027	\N	\N	1	2026-04-03 09:35:56.9258	1
36	1	remito	21	\N	\N	A1000028	\N	\N	1	2026-04-03 09:35:56.9258	1
37	1	remito	21	\N	\N	A1000029	\N	\N	1	2026-04-03 09:35:56.9258	1
38	1	remito	21	\N	\N	A1000030	\N	\N	1	2026-04-03 09:35:56.9258	1
39	1	remito	21	\N	\N	A1000031	\N	\N	1	2026-04-03 09:35:56.9258	1
40	1	remito	21	\N	\N	A1000032	\N	\N	1	2026-04-03 09:35:56.9258	1
41	1	remito	21	\N	\N	A1000033	\N	\N	1	2026-04-03 09:35:56.9258	1
42	1	remito	21	\N	\N	A1000034	\N	\N	1	2026-04-03 09:35:56.9258	1
43	1	remito	21	\N	\N	A1000035	\N	\N	1	2026-04-03 09:35:56.9258	1
44	1	remito	21	\N	\N	A1000036	\N	\N	1	2026-04-03 09:35:56.9258	1
45	1	remito	21	\N	\N	A1000037	\N	\N	1	2026-04-03 09:35:56.9258	1
46	1	remito	21	\N	\N	A1000038	\N	\N	1	2026-04-03 09:35:56.9258	1
47	1	remito	21	\N	\N	A1000039	\N	\N	1	2026-04-03 09:35:56.9258	1
48	1	remito	21	\N	\N	A1000040	\N	\N	1	2026-04-03 09:35:56.9258	1
49	1	remito	21	\N	\N	A1000041	\N	\N	1	2026-04-03 09:35:56.9258	1
50	1	remito	21	\N	\N	A1000042	\N	\N	1	2026-04-03 09:35:56.9258	1
51	1	remito	21	\N	\N	A1000043	\N	\N	1	2026-04-03 09:35:56.9258	1
52	1	remito	21	\N	\N	A1000044	\N	\N	1	2026-04-03 09:35:56.9258	1
53	1	remito	21	\N	\N	A1000045	\N	\N	1	2026-04-03 09:35:56.9258	1
54	1	remito	21	\N	\N	A1000046	\N	\N	1	2026-04-03 09:35:56.9258	1
55	1	remito	21	\N	\N	A1000047	\N	\N	1	2026-04-03 09:35:56.9258	1
56	1	remito	21	\N	\N	A1000048	\N	\N	1	2026-04-03 09:35:56.9258	1
57	1	remito	21	\N	\N	A1000049	\N	\N	1	2026-04-03 09:35:56.9258	1
58	1	remito	21	\N	\N	A1000050	\N	\N	1	2026-04-03 09:35:56.9258	1
59	1	remito	21	\N	\N	A1000051	\N	\N	1	2026-04-03 09:35:56.9258	1
60	1	remito	21	\N	\N	A1000052	\N	\N	1	2026-04-03 09:35:56.9258	1
61	1	remito	21	\N	\N	A1000053	\N	\N	1	2026-04-03 09:35:56.9258	1
62	1	remito	21	\N	\N	A1000054	\N	\N	1	2026-04-03 09:35:56.9258	1
63	1	remito	21	\N	\N	A1000055	\N	\N	1	2026-04-03 09:35:56.9258	1
64	1	remito	21	\N	\N	A1000056	\N	\N	1	2026-04-03 09:35:56.9258	1
65	1	remito	21	\N	\N	A1000057	\N	\N	1	2026-04-03 09:35:56.9258	1
66	1	remito	21	\N	\N	A1000058	\N	\N	1	2026-04-03 09:35:56.9258	1
67	1	remito	21	\N	\N	A1000059	\N	\N	1	2026-04-03 09:35:56.9258	1
68	1	remito	21	\N	\N	A1000060	\N	\N	1	2026-04-03 09:35:56.9258	1
69	1	remito	21	\N	\N	A1000061	\N	\N	1	2026-04-03 09:35:56.9258	1
70	1	remito	21	\N	\N	A1000062	\N	\N	1	2026-04-03 09:35:56.9258	1
71	1	remito	21	\N	\N	A1000063	\N	\N	1	2026-04-03 09:35:56.9258	1
72	1	remito	21	\N	\N	A1000064	\N	\N	1	2026-04-03 09:35:56.9258	1
73	1	remito	21	\N	\N	A1000065	\N	\N	1	2026-04-03 09:35:56.9258	1
74	1	remito	21	\N	\N	A1000066	\N	\N	1	2026-04-03 09:35:56.9258	1
75	1	remito	21	\N	\N	A1000067	\N	\N	1	2026-04-03 09:35:56.9258	1
76	1	remito	21	\N	\N	A1000068	\N	\N	1	2026-04-03 09:35:56.9258	1
77	1	remito	21	\N	\N	A1000069	\N	\N	1	2026-04-03 09:35:56.9258	1
78	1	remito	21	\N	\N	A1000070	\N	\N	1	2026-04-03 09:35:56.9258	1
79	1	remito	21	\N	\N	A1000071	\N	\N	1	2026-04-03 09:35:56.9258	1
80	1	remito	21	\N	\N	A1000072	\N	\N	1	2026-04-03 09:35:56.9258	1
81	1	remito	21	\N	\N	A1000073	\N	\N	1	2026-04-03 09:35:56.9258	1
82	1	remito	21	\N	\N	A1000074	\N	\N	1	2026-04-03 09:35:56.9258	1
83	1	remito	21	\N	\N	A1000075	\N	\N	1	2026-04-03 09:35:56.9258	1
84	1	remito	21	\N	\N	A1000076	\N	\N	1	2026-04-03 09:35:56.9258	1
85	1	remito	21	\N	\N	A1000077	\N	\N	1	2026-04-03 09:35:56.9258	1
86	1	remito	21	\N	\N	A1000078	\N	\N	1	2026-04-03 09:35:56.9258	1
87	1	remito	21	\N	\N	A1000079	\N	\N	1	2026-04-03 09:35:56.9258	1
88	1	remito	21	\N	\N	A1000080	\N	\N	1	2026-04-03 09:35:56.9258	1
89	1	remito	21	\N	\N	A1000081	\N	\N	1	2026-04-03 09:35:56.9258	1
90	1	remito	21	\N	\N	A1000082	\N	\N	1	2026-04-03 09:35:56.9258	1
91	1	remito	21	\N	\N	A1000083	\N	\N	1	2026-04-03 09:35:56.9258	1
92	1	remito	21	\N	\N	A1000084	\N	\N	1	2026-04-03 09:35:56.9258	1
93	1	remito	21	\N	\N	A1000085	\N	\N	1	2026-04-03 09:35:56.9258	1
94	1	remito	21	\N	\N	A1000086	\N	\N	1	2026-04-03 09:35:56.9258	1
95	1	remito	21	\N	\N	A1000087	\N	\N	1	2026-04-03 09:35:56.9258	1
96	1	remito	21	\N	\N	A1000088	\N	\N	1	2026-04-03 09:35:56.9258	1
97	1	remito	21	\N	\N	A1000089	\N	\N	1	2026-04-03 09:35:56.9258	1
98	1	remito	21	\N	\N	A1000090	\N	\N	1	2026-04-03 09:35:56.9258	1
99	1	remito	21	\N	\N	A1000091	\N	\N	1	2026-04-03 09:35:56.9258	1
100	1	remito	21	\N	\N	A1000092	\N	\N	1	2026-04-03 09:35:56.9258	1
101	1	remito	21	\N	\N	A1000093	\N	\N	1	2026-04-03 09:35:56.9258	1
102	1	remito	21	\N	\N	A1000094	\N	\N	1	2026-04-03 09:35:56.9258	1
103	1	remito	21	\N	\N	A1000095	\N	\N	1	2026-04-03 09:35:56.9258	1
104	1	remito	21	\N	\N	A1000096	\N	\N	1	2026-04-03 09:35:56.9258	1
105	1	remito	21	\N	\N	A1000097	\N	\N	1	2026-04-03 09:35:56.9258	1
106	1	remito	21	\N	\N	A1000098	\N	\N	1	2026-04-03 09:35:56.9258	1
107	1	remito	21	\N	\N	A1000099	\N	\N	1	2026-04-03 09:35:56.9258	1
108	1	remito	21	\N	\N	A1000100	\N	\N	1	2026-04-03 09:35:56.9258	1
109	1	remito	21	\N	\N	A1000101	\N	\N	1	2026-04-03 09:35:56.9258	1
110	1	remito	21	\N	\N	A1000102	\N	\N	1	2026-04-03 09:35:56.9258	1
111	1	remito	21	\N	\N	A1000103	\N	\N	1	2026-04-03 09:35:56.9258	1
112	1	remito	21	\N	\N	A1000104	\N	\N	1	2026-04-03 09:35:56.9258	1
113	1	remito	21	\N	\N	A1000105	\N	\N	1	2026-04-03 09:35:56.9258	1
114	1	remito	21	\N	\N	A1000106	\N	\N	1	2026-04-03 09:35:56.9258	1
115	1	remito	21	\N	\N	A1000107	\N	\N	1	2026-04-03 09:35:56.9258	1
116	1	remito	21	\N	\N	A1000108	\N	\N	1	2026-04-03 09:35:56.9258	1
117	1	remito	21	\N	\N	A1000109	\N	\N	1	2026-04-03 09:35:56.9258	1
118	1	remito	21	\N	\N	A1000110	\N	\N	1	2026-04-03 09:35:56.9258	1
119	1	remito	21	\N	\N	A1000111	\N	\N	1	2026-04-03 09:35:56.9258	1
120	1	remito	21	\N	\N	A1000112	\N	\N	1	2026-04-03 09:35:56.9258	1
121	1	remito	21	\N	\N	A1000113	\N	\N	1	2026-04-03 09:35:56.9258	1
122	1	remito	21	\N	\N	A1000114	\N	\N	1	2026-04-03 09:35:56.9258	1
123	1	remito	21	\N	\N	A1000115	\N	\N	1	2026-04-03 09:35:56.9258	1
124	1	remito	21	\N	\N	A1000116	\N	\N	1	2026-04-03 09:35:56.9258	1
125	1	remito	21	\N	\N	A1000117	\N	\N	1	2026-04-03 09:35:56.9258	1
126	1	remito	21	\N	\N	A1000118	\N	\N	1	2026-04-03 09:35:56.9258	1
127	1	remito	21	\N	\N	A1000119	\N	\N	1	2026-04-03 09:35:56.9258	1
128	1	remito	21	\N	\N	A1000120	\N	\N	1	2026-04-03 09:35:56.9258	1
129	1	remito	21	\N	\N	A1000121	\N	\N	1	2026-04-03 09:35:56.9258	1
130	1	remito	21	\N	\N	A1000122	\N	\N	1	2026-04-03 09:35:56.9258	1
131	1	remito	21	\N	\N	A1000123	\N	\N	1	2026-04-03 09:35:56.9258	1
132	1	remito	21	\N	\N	A1000124	\N	\N	1	2026-04-03 09:35:56.9258	1
133	1	remito	21	\N	\N	A1000125	\N	\N	1	2026-04-03 09:35:56.9258	1
134	1	remito	21	\N	\N	A1000126	\N	\N	1	2026-04-03 09:35:56.9258	1
135	1	remito	21	\N	\N	A1000127	\N	\N	1	2026-04-03 09:35:56.9258	1
136	1	remito	21	\N	\N	A1000128	\N	\N	1	2026-04-03 09:35:56.9258	1
137	1	remito	21	\N	\N	A1000129	\N	\N	1	2026-04-03 09:35:56.9258	1
138	1	remito	21	\N	\N	A1000130	\N	\N	1	2026-04-03 09:35:56.9258	1
139	1	remito	21	\N	\N	A1000131	\N	\N	1	2026-04-03 09:35:56.9258	1
140	1	remito	21	\N	\N	A1000132	\N	\N	1	2026-04-03 09:35:56.9258	1
141	1	remito	21	\N	\N	A1000133	\N	\N	1	2026-04-03 09:35:56.9258	1
142	1	remito	21	\N	\N	A1000134	\N	\N	1	2026-04-03 09:35:56.9258	1
143	1	remito	21	\N	\N	A1000135	\N	\N	1	2026-04-03 09:35:56.9258	1
144	1	remito	21	\N	\N	A1000136	\N	\N	1	2026-04-03 09:35:56.9258	1
145	1	remito	21	\N	\N	A1000137	\N	\N	1	2026-04-03 09:35:56.9258	1
146	1	remito	21	\N	\N	A1000138	\N	\N	1	2026-04-03 09:35:56.9258	1
147	1	remito	21	\N	\N	A1000139	\N	\N	1	2026-04-03 09:35:56.9258	1
148	1	remito	21	\N	\N	A1000140	\N	\N	1	2026-04-03 09:35:56.9258	1
149	1	remito	21	\N	\N	A1000141	\N	\N	1	2026-04-03 09:35:56.9258	1
150	1	remito	21	\N	\N	A1000142	\N	\N	1	2026-04-03 09:35:56.9258	1
151	1	remito	21	\N	\N	A1000143	\N	\N	1	2026-04-03 09:35:56.9258	1
152	1	remito	21	\N	\N	A1000144	\N	\N	1	2026-04-03 09:35:56.9258	1
153	1	remito	21	\N	\N	A1000145	\N	\N	1	2026-04-03 09:35:56.9258	1
154	1	remito	21	\N	\N	A1000146	\N	\N	1	2026-04-03 09:35:56.9258	1
155	1	remito	21	\N	\N	A1000147	\N	\N	1	2026-04-03 09:35:56.9258	1
156	1	remito	21	\N	\N	A1000148	\N	\N	1	2026-04-03 09:35:56.9258	1
157	1	remito	21	\N	\N	A1000149	\N	\N	1	2026-04-03 09:35:56.9258	1
158	1	remito	21	\N	\N	A1000150	\N	\N	1	2026-04-03 09:35:56.9258	1
159	1	remito	21	\N	\N	A1000151	\N	\N	1	2026-04-03 09:35:56.9258	1
160	1	remito	21	\N	\N	A1000152	\N	\N	1	2026-04-03 09:35:56.9258	1
161	1	remito	21	\N	\N	A1000153	\N	\N	1	2026-04-03 09:35:56.9258	1
162	1	remito	21	\N	\N	A1000154	\N	\N	1	2026-04-03 09:35:56.9258	1
163	1	remito	21	\N	\N	A1000155	\N	\N	1	2026-04-03 09:35:56.9258	1
164	1	remito	21	\N	\N	A1000156	\N	\N	1	2026-04-03 09:35:56.9258	1
165	1	remito	21	\N	\N	A1000157	\N	\N	1	2026-04-03 09:35:56.9258	1
166	1	remito	21	\N	\N	A1000158	\N	\N	1	2026-04-03 09:35:56.9258	1
167	1	remito	21	\N	\N	A1000159	\N	\N	1	2026-04-03 09:35:56.9258	1
168	1	remito	21	\N	\N	A1000160	\N	\N	1	2026-04-03 09:35:56.9258	1
169	1	remito	21	\N	\N	A1000161	\N	\N	1	2026-04-03 09:35:56.9258	1
170	1	remito	21	\N	\N	A1000162	\N	\N	1	2026-04-03 09:35:56.9258	1
171	1	remito	21	\N	\N	A1000163	\N	\N	1	2026-04-03 09:35:56.9258	1
172	1	remito	21	\N	\N	A1000164	\N	\N	1	2026-04-03 09:35:56.9258	1
173	1	remito	21	\N	\N	A1000165	\N	\N	1	2026-04-03 09:35:56.9258	1
174	1	remito	21	\N	\N	A1000166	\N	\N	1	2026-04-03 09:35:56.9258	1
175	1	remito	21	\N	\N	A1000167	\N	\N	1	2026-04-03 09:35:56.9258	1
176	1	remito	21	\N	\N	A1000168	\N	\N	1	2026-04-03 09:35:56.9258	1
177	1	remito	21	\N	\N	A1000169	\N	\N	1	2026-04-03 09:35:56.9258	1
178	1	remito	21	\N	\N	A1000170	\N	\N	1	2026-04-03 09:35:56.9258	1
179	1	remito	21	\N	\N	A1000171	\N	\N	1	2026-04-03 09:35:56.9258	1
180	1	remito	21	\N	\N	A1000172	\N	\N	1	2026-04-03 09:35:56.9258	1
181	1	remito	21	\N	\N	A1000173	\N	\N	1	2026-04-03 09:35:56.9258	1
182	1	remito	21	\N	\N	A1000174	\N	\N	1	2026-04-03 09:35:56.9258	1
183	1	remito	21	\N	\N	A1000175	\N	\N	1	2026-04-03 09:35:56.9258	1
184	1	remito	21	\N	\N	A1000176	\N	\N	1	2026-04-03 09:35:56.9258	1
185	1	remito	21	\N	\N	A1000177	\N	\N	1	2026-04-03 09:35:56.9258	1
186	1	remito	21	\N	\N	A1000178	\N	\N	1	2026-04-03 09:35:56.9258	1
187	1	remito	21	\N	\N	A1000179	\N	\N	1	2026-04-03 09:35:56.9258	1
188	1	remito	21	\N	\N	A1000180	\N	\N	1	2026-04-03 09:35:56.9258	1
189	1	remito	21	\N	\N	A1000181	\N	\N	1	2026-04-03 09:35:56.9258	1
190	1	remito	21	\N	\N	A1000182	\N	\N	1	2026-04-03 09:35:56.9258	1
191	1	remito	21	\N	\N	A1000183	\N	\N	1	2026-04-03 09:35:56.9258	1
192	1	remito	21	\N	\N	A1000184	\N	\N	1	2026-04-03 09:35:56.9258	1
193	1	remito	21	\N	\N	A1000185	\N	\N	1	2026-04-03 09:35:56.9258	1
194	1	remito	21	\N	\N	A1000186	\N	\N	1	2026-04-03 09:35:56.9258	1
195	1	remito	21	\N	\N	A1000187	\N	\N	1	2026-04-03 09:35:56.9258	1
196	1	remito	21	\N	\N	A1000188	\N	\N	1	2026-04-03 09:35:56.9258	1
197	1	remito	21	\N	\N	A1000189	\N	\N	1	2026-04-03 09:35:56.9258	1
198	1	remito	21	\N	\N	A1000190	\N	\N	1	2026-04-03 09:35:56.9258	1
199	1	remito	21	\N	\N	A1000191	\N	\N	1	2026-04-03 09:35:56.9258	1
200	1	remito	21	\N	\N	A1000192	\N	\N	1	2026-04-03 09:35:56.9258	1
201	1	remito	21	\N	\N	A1000193	\N	\N	1	2026-04-03 09:35:56.9258	1
202	1	remito	21	\N	\N	A1000194	\N	\N	1	2026-04-03 09:35:56.9258	1
203	1	remito	21	\N	\N	A1000195	\N	\N	1	2026-04-03 09:35:56.9258	1
204	1	remito	21	\N	\N	A1000196	\N	\N	1	2026-04-03 09:35:56.9258	1
205	1	remito	21	\N	\N	A1000197	\N	\N	1	2026-04-03 09:35:56.9258	1
206	1	remito	21	\N	\N	A1000198	\N	\N	1	2026-04-03 09:35:56.9258	1
207	1	remito	21	\N	\N	A1000199	\N	\N	1	2026-04-03 09:35:56.9258	1
208	1	remito	21	\N	\N	A1000200	\N	\N	1	2026-04-03 09:35:56.9258	1
209	1	remito	21	\N	\N	A1000201	\N	\N	1	2026-04-03 09:35:56.9258	1
210	1	remito	21	\N	\N	A1000202	\N	\N	1	2026-04-03 09:35:56.9258	1
211	1	remito	21	\N	\N	A1000203	\N	\N	1	2026-04-03 09:35:56.9258	1
212	1	remito	21	\N	\N	A1000204	\N	\N	1	2026-04-03 09:35:56.9258	1
213	1	remito	21	\N	\N	A1000205	\N	\N	1	2026-04-03 09:35:56.9258	1
214	1	remito	21	\N	\N	A1000206	\N	\N	1	2026-04-03 09:35:56.9258	1
215	1	remito	21	\N	\N	A1000207	\N	\N	1	2026-04-03 09:35:56.9258	1
216	1	remito	21	\N	\N	A1000208	\N	\N	1	2026-04-03 09:35:56.9258	1
217	1	remito	21	\N	\N	A1000209	\N	\N	1	2026-04-03 09:35:56.9258	1
218	1	remito	21	\N	\N	A1000210	\N	\N	1	2026-04-03 09:35:56.9258	1
219	1	remito	21	\N	\N	A1000211	\N	\N	1	2026-04-03 09:35:56.9258	1
220	1	remito	21	\N	\N	A1000212	\N	\N	1	2026-04-03 09:35:56.9258	1
221	1	remito	21	\N	\N	A1000213	\N	\N	1	2026-04-03 09:35:56.9258	1
222	1	remito	21	\N	\N	A1000214	\N	\N	1	2026-04-03 09:35:56.9258	1
223	1	remito	21	\N	\N	A1000215	\N	\N	1	2026-04-03 09:35:56.9258	1
224	1	remito	21	\N	\N	A1000216	\N	\N	1	2026-04-03 09:35:56.9258	1
225	1	remito	21	\N	\N	A1000217	\N	\N	1	2026-04-03 09:35:56.9258	1
226	1	remito	21	\N	\N	A1000218	\N	\N	1	2026-04-03 09:35:56.9258	1
227	1	remito	21	\N	\N	A1000219	\N	\N	1	2026-04-03 09:35:56.9258	1
228	1	remito	21	\N	\N	A1000220	\N	\N	1	2026-04-03 09:35:56.9258	1
229	1	remito	21	\N	\N	A1000221	\N	\N	1	2026-04-03 09:35:56.9258	1
230	1	remito	21	\N	\N	A1000222	\N	\N	1	2026-04-03 09:35:56.9258	1
231	1	remito	21	\N	\N	A1000223	\N	\N	1	2026-04-03 09:35:56.9258	1
232	1	remito	21	\N	\N	A1000224	\N	\N	1	2026-04-03 09:35:56.9258	1
233	1	remito	21	\N	\N	A1000225	\N	\N	1	2026-04-03 09:35:56.9258	1
234	1	remito	21	\N	\N	A1000226	\N	\N	1	2026-04-03 09:35:56.9258	1
235	1	remito	21	\N	\N	A1000227	\N	\N	1	2026-04-03 09:35:56.9258	1
\.


--
-- Data for Name: labor_items; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.labor_items (id, empresa_id, name, type, sector_id, provider_id, cost, created_at) FROM stdin;
\.


--
-- Data for Name: labor_operations; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.labor_operations (id, empresa_id, name, code, type, sector_id, provider_id, cost_type, cost, unit, notes, active, createdat, updatedat) FROM stdin;
3	1	costura 3	cost3	Interno	3	\N	hour	400.0000	hora	jjjj	t	2026-03-15 00:30:48.705813	2026-03-21 17:07:52.843543
2	1	Costura2	CRTE	Interno	3	\N	hour	500.0000	hora	Corte de indumentaria superior	t	2026-03-15 00:22:04.793614	2026-03-21 17:08:17.490215
4	1	jhhj	ghgg	Interno	4	\N	hour	666.0000	hora	gghghgg	t	2026-03-15 00:35:42.02747	2026-03-21 17:08:22.892157
5	1	Costura externa	cost ext	Externo	\N	5	hour	100.0000	hora	1111	t	2026-03-15 08:35:57.380075	2026-03-21 17:08:33.683824
7	1	EXTERNO2	MOB-EXTERNO2	Externo	\N	6	hour	1000.0000	hora	EXTERNO DE PRUEBA	t	2026-03-25 18:43:20.513791	2026-03-25 19:20:40.170194
6	1	Confección Remera	MOB-CONFECCI	Externo	\N	2	hour	1000.0000	hora	fgf	t	2026-03-25 18:17:12.564344	2026-03-25 20:56:50.405334
\.


--
-- Data for Name: labor_sectors; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.labor_sectors (id, empresa_id, name, created_at, labor_id) FROM stdin;
\.


--
-- Data for Name: licence_payments; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.licence_payments (id, empresa_id, mp_preference_id, mp_payment_id, amount, status, billing_period_start, billing_period_end, created_at) FROM stdin;
\.


--
-- Data for Name: manualremitoitems; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.manualremitoitems (id, remitoid, variantid, description, quantity, unitprice, ivarate, input_id, poid) FROM stdin;
3	3	279	Buzo BRNX (fluor NS)	199.00	0.00	21.00	\N	\N
4	4	117	PANTALONES (ver XL)	10.00	0.00	21.00	\N	\N
7	7	278	Buzo BRNX (fluor NL)	1.00	10.00	21.00	\N	\N
8	8	278	Buzo BRNX (fluor NL)	101.00	1000.00	21.00	\N	\N
9	9	280	Buzo BRNX (fluor NXL)	31.00	3000.00	21.00	\N	\N
10	10	278	Buzo BRNX (fluor NL)	9.00	6000.00	21.00	\N	\N
11	11	278	Buzo BRNX (fluor NL)	1.00	7500.00	21.00	\N	\N
12	12	280	Buzo BRNX (fluor NXL)	1000.00	8650.00	21.00	\N	\N
13	13	279	Buzo BRNX (fluor NS)	50.00	8200.00	21.00	\N	\N
14	14	\N	Tela Roja BK1	100.00	222.00	21.00	\N	\N
15	14	\N	Hilo Rojo BK1	100.00	632.00	21.00	\N	\N
16	15	\N	Hilo Rojo BK1	200.00	632.00	21.00	\N	\N
17	15	\N	Tela Roja BK1	200.00	222.00	21.00	\N	\N
18	16	\N	Hilo Rojo BK1	1.00	632.00	21.00	\N	\N
19	16	\N	Tela Roja BK1	1.00	222.00	21.00	\N	\N
20	17	278	Buzo BRNX (fluor NL)	500.00	10000.00	21.00	\N	\N
21	18	\N	Hilo Rojo BK1	100.00	632.00	21.00	\N	\N
22	19	279	Buzo BRNX (fluor NS)	100.00	12000.00	21.00	\N	\N
26	22	\N	Hilo Rojo BK1	30.00	1500.00	21.00	\N	\N
27	22	\N	Tela Roja BK1	10.00	1800.00	21.00	\N	\N
28	23	\N	Mouse	10.00	5000.00	21.00	\N	\N
29	23	\N	teclado	15.00	6000.00	21.00	\N	\N
30	24	\N	Tela Roja BK1	20.00	25200.00	21.00	\N	\N
31	25	\N	mouse inalámbrico	6.00	8520.00	21.00	\N	\N
32	25	\N	teclado inalambrico	15.00	1500.00	21.00	\N	\N
33	25	\N	servidor dell 1425	2.00	2500000.00	21.00	\N	\N
34	25	\N	switch 48ports	1.00	8000.00	21.00	\N	\N
35	25	\N	Telacod + Mouse ligitech	10.00	4500.00	21.00	\N	\N
36	25	\N	router 14 rtf	2.00	15000.00	21.00	\N	\N
37	26	\N	Tela Roja BK1	10.00	9000.00	21.00	1	31
38	26	\N	Hilo Rojo BK1	12.00	98000.00	21.00	2	32
39	27	\N	Tela Roja BK1	600.00	1500.00	21.00	1	33
40	27	\N	Hilo Rojo BK1	600.00	1600.00	21.00	2	33
41	28	\N	FRENTE-LOGO-SE	10.00	7600.00	21.00	5	34
\.


--
-- Data for Name: manualremitos; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.manualremitos (id, empresa_id, providerid, remitonumber, docdate, providername, notes, status, createdat, poid, freight, labels_printed, internal_number) FROM stdin;
3	1	2	1-1231	2026-03-08	\N		Invoiced	2026-03-07 23:32:06.783895	\N	0.00	f	R-00003
4	1	1	1-777	2026-03-08	\N		Invoiced	2026-03-07 23:39:58.548444	\N	0.00	f	R-00004
7	1	2	001-00847555	2026-03-21	\N		Invoiced	2026-03-21 11:27:27.537612	3	0.00	f	R-00007
8	1	2	002-0088787	2026-03-21	\N		Invoiced	2026-03-21 11:34:34.600606	1	0.00	f	R-00008
10	1	2	0002-00874521	2026-03-21	\N		Invoiced	2026-03-21 11:47:01.888871	4	0.00	f	R-00010
11	1	2	001-00545	2026-03-21	\N		Invoiced	2026-03-21 14:19:14.794406	5	1000.00	f	R-00011
12	1	2	002-009653	2026-03-21	\N		Invoiced	2026-03-21 17:42:24.223246	6	10000.00	f	R-00012
13	1	2	002-0051020	2026-03-22	\N		Invoiced	2026-03-21 21:52:05.328571	7	0.00	f	R-00013
14	1	5	005-0002	2026-03-25	\N		Invoiced	2026-03-25 18:29:40.178646	10	0.00	f	R-00014
15	1	5	001-222222	2026-03-25	\N		Invoiced	2026-03-25 19:15:32.622311	11	0.00	f	R-00015
17	1	2	005-009999	2026-03-27	\N		Invoiced	2026-03-27 09:54:28.327627	12	0.00	f	R-00017
18	1	5	0007-00988	2026-03-27	\N		Invoiced	2026-03-27 12:54:35.761502	14	0.00	f	R-00018
16	1	5	005-000556565	2026-03-27	\N		Invoiced	2026-03-27 09:52:47.296975	13	0.00	f	R-00016
9	1	2	002-0052432	2026-03-21	\N		Invoiced	2026-03-21 11:37:17.825129	2	0.00	t	R-00009
19	1	2	005-00055544	2026-03-28	\N		Invoiced	2026-03-28 14:35:59.16008	19	0.00	f	R-00019
22	1	5	001-00055529	2026-04-04	\N		Invoiced	2026-04-03 23:48:03.132527	20	0.00	f	R-00020
23	1	5	001-002022274	2026-04-04	\N		Invoiced	2026-04-03 23:49:16.018372	21	0.00	f	R-00021
24	1	5	001-00879999	2026-04-04	\N		Invoiced	2026-04-04 00:22:49.440542	30	0.00	f	R-00022
25	1	11	003-0015525	2026-04-04	\N		Invoiced	2026-04-04 00:43:08.92927	27	0.00	f	R-00023
26	1	5	002-0025100	2026-04-04	\N		Invoiced	2026-04-04 01:08:57.576646	31	0.00	f	R-00024
27	1	5	004-00521	2026-04-04	\N		Invoiced	2026-04-04 02:01:57.572589	33	0.00	f	R-00025
28	1	2	005-0032311	2026-04-04	\N		Invoiced	2026-04-04 11:35:16.35394	34	0.00	f	R-00026
\.


--
-- Data for Name: medios_pago; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.medios_pago (id, empresa_id, nombre, tipo, caja_destino_id, is_active, created_at) FROM stdin;
\.


--
-- Data for Name: movimientos; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.movimientos (id, empresa_id, tipo, categoria_id, caja_id, caja_destino_id, monto, concepto, metodo_pago, referencia, afip_cae, afip_cae_vto, afip_ptovta, afip_cbte_tipo, doc_tipo, doc_nro, estado, sale_id, provider_id, user_id, created_at, updated_at, pointsofsale_id, purchase_id, production_order_id) FROM stdin;
1	1	INGRESO	\N	1	\N	169.40	Venta #3 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	3	\N	1	2026-03-01 15:26:45.054	2026-03-25 16:42:29.3695	\N	\N	\N
2	1	INGRESO	\N	1	\N	254.10	Venta #4 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	4	\N	1	2026-03-01 15:27:15.502	2026-03-25 16:42:29.378395	\N	\N	\N
3	1	INGRESO	\N	1	\N	2395.80	Venta #5 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	5	\N	1	2026-03-01 15:30:38.864	2026-03-25 16:42:29.380157	\N	\N	\N
4	1	INGRESO	\N	1	\N	338.80	Venta #6 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	6	\N	1	2026-03-01 15:36:05.369	2026-03-25 16:42:29.381947	\N	\N	\N
5	1	INGRESO	\N	1	\N	193.60	Venta #7 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	7	\N	1	2026-03-01 17:26:11.737	2026-03-25 16:42:29.383447	\N	\N	\N
6	1	INGRESO	\N	1	\N	387.20	Venta #8 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	8	\N	1	2026-03-01 17:26:56.115	2026-03-25 16:42:29.385718	\N	\N	\N
7	1	INGRESO	\N	1	\N	290.40	Venta #9 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	9	\N	1	2026-03-01 17:27:34.554	2026-03-25 16:42:29.387504	\N	\N	\N
8	1	INGRESO	\N	1	\N	96.80	Venta #10 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	10	\N	1	2026-02-28 12:10:05.54	2026-03-25 16:42:29.388856	\N	\N	\N
9	1	INGRESO	\N	1	\N	605.00	Venta #11 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	11	\N	1	2026-02-22 12:17:29.283	2026-03-25 16:42:29.390399	\N	\N	\N
10	1	INGRESO	\N	1	\N	14374.80	Venta #12 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	12	\N	1	2026-03-01 12:27:20.558	2026-03-25 16:42:29.391736	\N	\N	\N
11	1	INGRESO	\N	1	\N	1343.10	Venta #13 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	13	\N	1	2026-03-02 12:28:36.026	2026-03-25 16:42:29.392849	\N	\N	\N
12	1	INGRESO	\N	1	\N	1258.40	Venta #17 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	17	\N	1	2026-03-02 13:44:55.426	2026-03-25 16:42:29.394003	\N	\N	\N
13	1	INGRESO	\N	1	\N	3872.00	Venta #18 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	18	\N	1	2026-03-02 13:51:41.828	2026-03-25 16:42:29.395017	\N	\N	\N
14	1	INGRESO	\N	1	\N	181.50	Venta #21 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	21	\N	1	2026-03-02 14:28:30.178	2026-03-25 16:42:29.396023	\N	\N	\N
15	1	INGRESO	\N	1	\N	1197.90	Venta #22 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	22	\N	1	2026-03-02 15:08:49.247	2026-03-25 16:42:29.397044	\N	\N	\N
16	1	INGRESO	\N	1	\N	48.40	Venta #23 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	23	\N	1	2026-03-02 15:09:36.996	2026-03-25 16:42:29.398499	\N	\N	\N
17	1	INGRESO	\N	1	\N	847.00	Venta #24 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	24	\N	1	2026-03-03 20:55:34.562	2026-03-25 16:42:29.399655	\N	\N	\N
18	1	INGRESO	\N	1	\N	242.00	Venta #25 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	25	\N	1	2026-03-03 20:58:48.46	2026-03-25 16:42:29.40145	\N	\N	\N
19	1	INGRESO	\N	1	\N	1173.70	Venta #26 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	26	\N	1	2026-03-03 21:00:02.442	2026-03-25 16:42:29.403963	\N	\N	\N
20	1	INGRESO	\N	1	\N	2359.50	Venta #27 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	27	\N	1	2026-03-03 21:58:02.002	2026-03-25 16:42:29.405393	\N	\N	\N
21	1	INGRESO	\N	1	\N	447.70	Venta #28 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	28	\N	1	2026-03-03 22:29:08.669	2026-03-25 16:42:29.406568	\N	\N	\N
22	1	INGRESO	\N	1	\N	181.50	Venta #29 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	29	\N	1	2026-03-03 22:31:57.001	2026-03-25 16:42:29.407653	\N	\N	\N
23	1	INGRESO	\N	1	\N	8869.30	Venta #30 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	30	\N	1	2026-03-04 22:57:45.023	2026-03-25 16:42:29.408652	\N	\N	\N
24	1	INGRESO	\N	1	\N	1197.90	Venta #31 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	31	\N	1	2026-03-06 23:03:55.234	2026-03-25 16:42:29.410804	\N	\N	\N
25	1	INGRESO	\N	1	\N	665.50	Venta #32 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	32	\N	1	2026-03-06 23:05:24.787	2026-03-25 16:42:29.41186	\N	\N	\N
26	1	INGRESO	\N	1	\N	447.70	Venta #33 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	33	\N	1	2026-03-07 10:36:51.954	2026-03-25 16:42:29.413373	\N	\N	\N
27	1	INGRESO	\N	1	\N	1197.90	Venta #36 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	36	\N	1	2026-03-07 11:40:40.713	2026-03-25 16:42:29.414571	\N	\N	\N
28	1	INGRESO	\N	1	\N	665.50	Venta #37 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	37	\N	1	2026-03-07 11:55:18.802	2026-03-25 16:42:29.415983	\N	\N	\N
29	1	INGRESO	\N	1	\N	181.50	Venta #38 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	38	\N	1	2026-03-07 12:10:55.753	2026-03-25 16:42:29.417385	\N	\N	\N
30	1	INGRESO	\N	1	\N	665.50	Venta #39 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	39	\N	1	2026-03-07 12:16:56.969	2026-03-25 16:42:29.419304	\N	\N	\N
31	1	INGRESO	\N	1	\N	990.00	Venta #42 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	42	\N	1	2026-03-07 12:29:28.253	2026-03-25 16:42:29.42021	\N	\N	\N
32	1	INGRESO	\N	1	\N	990.00	Venta #43 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	43	\N	1	2026-03-07 12:30:14.805	2026-03-25 16:42:29.421048	\N	\N	\N
33	1	INGRESO	\N	1	\N	2220.00	Venta #44 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	44	\N	1	2026-03-07 14:27:22.587	2026-03-25 16:42:29.421795	\N	\N	\N
34	1	INGRESO	\N	1	\N	840.00	Venta #45 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	45	\N	1	2026-03-08 00:53:06.021	2026-03-25 16:42:29.422413	\N	\N	\N
35	1	INGRESO	\N	1	\N	1000.00	Venta #46 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	46	\N	1	2026-03-08 00:58:46.678	2026-03-25 16:42:29.422986	\N	\N	\N
36	1	INGRESO	\N	1	\N	266.20	Venta #47 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	47	\N	1	2026-03-08 10:31:40.316	2026-03-25 16:42:29.423522	\N	\N	\N
37	1	INGRESO	\N	1	\N	121.00	Venta #48 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	48	\N	1	2026-03-08 10:33:14.751	2026-03-25 16:42:29.424063	\N	\N	\N
38	1	INGRESO	\N	1	\N	145.20	Venta #49 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	49	\N	1	2026-03-08 10:37:29.864	2026-03-25 16:42:29.424577	\N	\N	\N
39	1	INGRESO	\N	1	\N	242.00	Venta #50 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	50	\N	1	2026-03-08 10:38:17.125	2026-03-25 16:42:29.425132	\N	\N	\N
40	1	INGRESO	\N	1	\N	3194.40	Venta #51 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	51	\N	1	2026-03-10 13:41:44.9	2026-03-25 16:42:29.425654	\N	\N	\N
41	1	INGRESO	\N	1	\N	17923.81	Venta #52 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	52	\N	1	2026-03-21 09:59:25.843	2026-03-25 16:42:29.42622	\N	\N	\N
42	1	INGRESO	\N	1	\N	14653.10	Venta #53 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	53	\N	1	2026-03-22 01:13:26.941	2026-03-25 16:42:29.4268	\N	\N	\N
43	1	INGRESO	\N	1	\N	14653.10	Venta #59 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	59	\N	1	2026-03-22 16:07:51.49	2026-03-25 16:42:29.427307	\N	\N	\N
44	1	INGRESO	\N	1	\N	14653.10	Venta #73 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	73	\N	1	2026-03-23 22:55:05.421	2026-03-25 16:42:29.428481	\N	\N	\N
45	1	INGRESO	\N	1	\N	594150.00	Venta #75 (Migración)	Card	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	75	\N	1	2026-03-23 22:58:10.3	2026-03-25 16:42:29.429278	\N	\N	\N
46	1	INGRESO	\N	1	\N	594150.00	Venta #77 (Migración)	Card	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	77	\N	1	2026-03-23 23:17:07.446	2026-03-25 16:42:29.429849	\N	\N	\N
47	1	INGRESO	\N	1	\N	594150.00	Venta #78 (Migración)	Card	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	78	\N	1	2026-03-23 23:31:54.793	2026-03-25 16:42:29.43044	\N	\N	\N
48	1	INGRESO	\N	1	\N	594150.00	Venta #79 (Migración)	Card	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	79	\N	1	2026-03-23 23:38:30.168	2026-03-25 16:42:29.430964	\N	\N	\N
49	1	INGRESO	\N	1	\N	29306.20	Venta #83 (Migración)	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	83	\N	1	2026-03-24 22:32:27.332	2026-03-25 16:42:29.431581	\N	\N	\N
50	1	INGRESO	\N	1	\N	5200.00	Venta #82 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	82	\N	1	2026-03-24 00:05:35.823	2026-03-25 16:42:29.432127	\N	\N	\N
51	1	INGRESO	\N	1	\N	3194.40	Venta #57 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	57	\N	1	2026-03-22 13:43:32.668	2026-03-25 16:42:29.433072	\N	\N	\N
52	1	INGRESO	\N	1	\N	435.60	Venta #2 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	2	\N	1	2026-03-01 15:12:45.559	2026-03-25 16:42:29.433984	\N	\N	\N
53	1	INGRESO	\N	1	\N	14653.10	Venta #56 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	56	\N	1	2026-03-22 13:27:52.098	2026-03-25 16:42:29.435553	\N	\N	\N
54	1	INGRESO	\N	1	\N	594150.00	Venta #76 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	76	\N	1	2026-03-23 23:02:36.854	2026-03-25 16:42:29.436241	\N	\N	\N
55	1	INGRESO	\N	1	\N	1200.00	Venta #81 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	81	\N	1	2026-03-23 23:46:20.682	2026-03-25 16:42:29.436829	\N	\N	\N
56	1	INGRESO	\N	1	\N	29306.20	Venta #84 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	84	\N	1	2026-03-24 22:33:19.739	2026-03-25 16:42:29.437364	\N	\N	\N
57	1	INGRESO	\N	1	\N	14653.10	Venta #74 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	74	\N	1	2026-03-23 22:55:22.45	2026-03-25 16:42:29.437885	\N	\N	\N
58	1	INGRESO	\N	1	\N	266.20	Venta #58 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	58	\N	1	2026-03-22 13:44:11.334	2026-03-25 16:42:29.438496	\N	\N	\N
59	1	INGRESO	\N	1	\N	435.60	Venta #1 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	1	\N	1	2026-03-01 15:09:22.794	2026-03-25 16:42:29.439046	\N	\N	\N
60	1	EGRESO	\N	1	\N	121000.00	Compra a Proveedor #2 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-08 00:00:00	2026-03-25 16:42:48.056784	\N	20	\N
61	1	EGRESO	\N	1	\N	33517.00	Compra a Proveedor #5 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	5	1	2026-03-15 00:00:00	2026-03-25 16:42:48.060734	\N	26	\N
62	1	EGRESO	\N	1	\N	22941.60	Compra a Proveedor #5 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	5	1	2026-03-18 00:00:00	2026-03-25 16:42:48.062406	\N	27	\N
63	1	EGRESO	\N	1	\N	24079.00	Compra a Proveedor #2 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-08 00:00:00	2026-03-25 16:42:48.063777	\N	11	\N
64	1	EGRESO	\N	1	\N	1222100.00	Compra a Proveedor #2 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-08 00:00:00	2026-03-25 16:42:48.066924	\N	17	\N
65	1	EGRESO	\N	1	\N	9075.00	Compra a Proveedor #2 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-21 00:00:00	2026-03-25 16:42:48.068991	\N	33	\N
66	1	EGRESO	\N	1	\N	112530.00	Compra a Proveedor #2 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-21 00:00:00	2026-03-25 16:42:48.070528	\N	31	\N
67	1	EGRESO	\N	1	\N	10466500.00	Compra a Proveedor #2 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-21 00:00:00	2026-03-25 16:42:48.0718	\N	34	\N
68	1	EGRESO	\N	1	\N	2420000.00	Compra a Proveedor #2 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-08 00:00:00	2026-03-25 16:42:48.073256	\N	18	\N
69	1	EGRESO	\N	1	\N	12100.00	Compra a Proveedor #2 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-07 00:00:00	2026-03-25 16:42:48.074313	\N	2	\N
70	1	EGRESO	\N	1	\N	605000.00	Compra a Proveedor #1 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	1	1	2026-03-08 00:00:00	2026-03-25 16:42:48.07538	\N	15	\N
71	1	EGRESO	\N	1	\N	10648.00	Compra a Proveedor #1 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	1	1	2026-03-08 00:00:00	2026-03-25 16:42:48.0765	\N	13	\N
72	1	EGRESO	\N	1	\N	665500.00	Compra a Proveedor #2 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-08 00:00:00	2026-03-25 16:42:48.077749	\N	21	\N
73	1	EGRESO	\N	1	\N	335170.00	Compra a Proveedor #2 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-08 00:00:00	2026-03-25 16:42:48.078792	\N	5	\N
74	1	EGRESO	\N	1	\N	5445000.00	Compra a Proveedor #2 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-08 00:00:00	2026-03-25 16:42:48.079883	\N	19	\N
75	1	EGRESO	\N	1	\N	65340.00	Compra a Proveedor #2 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-21 00:00:00	2026-03-25 16:42:48.08093	\N	32	\N
76	1	EGRESO	\N	1	\N	122210.00	Compra a Proveedor #2 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-21 00:00:00	2026-03-25 16:42:48.082205	\N	30	\N
77	1	EGRESO	\N	1	\N	12100.00	Compra a Proveedor #2 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-21 00:00:00	2026-03-25 16:42:48.083782	\N	29	\N
78	1	EGRESO	\N	1	\N	120879.00	Compra a Proveedor #2 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-08 00:00:00	2026-03-25 16:42:48.085973	\N	16	\N
79	1	EGRESO	\N	1	\N	5590.20	Compra a Proveedor #1 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	1	1	2026-03-08 00:00:00	2026-03-25 16:42:48.087405	\N	4	\N
80	1	EGRESO	\N	1	\N	12100.00	Compra a Proveedor #2 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-07 00:00:00	2026-03-25 16:42:48.088944	\N	1	\N
81	1	EGRESO	\N	1	\N	161317.20	Compra a Proveedor #2 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-10 00:00:00	2026-03-25 16:42:48.090127	\N	22	\N
82	1	EGRESO	\N	1	\N	677345.90	Compra a Proveedor #2 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-08 00:00:00	2026-03-25 16:42:48.091187	\N	3	\N
83	1	EGRESO	\N	1	\N	3726.80	Compra a Proveedor #2 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-08 00:00:00	2026-03-25 16:42:48.092373	\N	14	\N
84	1	EGRESO	\N	1	\N	496100.00	Compra a Proveedor #2 (Migración)	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-22 00:00:00	2026-03-25 16:42:48.093523	\N	35	\N
85	1	INGRESO	\N	1	\N	7300.00	Cobro Venta FAC-001-00000023	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	85	\N	1	2026-03-25 17:07:07.219815	2026-03-25 17:07:07.219815	\N	\N	\N
86	1	INGRESO	\N	1	\N	12905.00	Cobro Venta FAC-001-00000024	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	86	\N	1	2026-03-25 17:11:09.318285	2026-03-25 17:11:09.318285	\N	\N	\N
87	1	INGRESO	\N	1	\N	3000.00	Cobro Venta FAC-001-00000025	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	87	\N	1	2026-03-25 17:16:18.666143	2026-03-25 17:16:18.666143	\N	\N	\N
88	1	INGRESO	\N	1	\N	3000.00	Cobro Venta REC-001-00000009	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	88	\N	1	2026-03-25 17:16:41.907224	2026-03-25 17:16:41.907224	\N	\N	\N
89	1	INGRESO	\N	1	\N	5000.00	Cobro Venta FAC-001-00000026	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	89	\N	1	2026-03-25 17:27:39.561244	2026-03-25 17:27:39.561244	\N	\N	\N
90	1	EGRESO	\N	1	\N	20000.00	Pago de Factura Compra 001-00999666	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-25 17:52:56.878652	2026-03-25 17:52:56.878652	\N	36	\N
91	1	EGRESO	\N	1	\N	200000.00	Pago de Factura Compra 001-008525	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-25 18:01:44.637541	2026-03-25 18:01:44.637541	\N	35	\N
92	1	EGRESO	\N	1	\N	50000.00	Pago de Factura Compra 001-3333333	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	5	1	2026-03-25 18:30:18.166141	2026-03-25 18:30:18.166141	\N	37	\N
93	1	EGRESO	\N	1	\N	200000.00	Pago de Factura Compra 005-007474740	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	5	1	2026-03-25 19:16:26.794795	2026-03-25 19:16:26.794795	\N	38	\N
94	1	INGRESO	\N	1	\N	20000.00	Cobro Venta FAC-001-00000027	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	90	\N	1	2026-03-25 23:05:53.389533	2026-03-25 23:05:53.389533	\N	\N	\N
95	1	INGRESO	\N	1	\N	50000.00	Cobro de deuda a Cliente BANCO DE LA NACION ARGENTINA	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	\N	1	2026-03-26 00:02:15.609801	2026-03-26 00:02:15.609801	\N	\N	\N
96	1	INGRESO	\N	1	\N	594150.00	Cobro Venta FAC-001-00000029	Card	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	91	\N	1	2026-03-26 13:29:56.885686	2026-03-26 13:29:56.885686	\N	\N	\N
97	1	EGRESO	\N	1	\N	2000000.00	Pago de Factura Compra 001-005555	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-27 09:57:50.064959	2026-03-27 09:57:50.064959	\N	40	\N
98	1	EGRESO	\N	1	\N	40500.00	Pago de Factura Compra 001-00999666	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-27 10:01:24.948577	2026-03-27 10:01:24.948577	\N	36	\N
99	1	INGRESO	\N	1	\N	20000.00	Cobro Venta FAC-001-00000028	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	92	\N	1	2026-03-27 10:04:03.453682	2026-03-27 10:04:03.453682	\N	\N	\N
100	1	INGRESO	\N	1	\N	43959.30	Cobro Venta FAC-001-00000029	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	93	\N	1	2026-03-27 12:48:38.024335	2026-03-27 12:48:38.024335	\N	\N	\N
101	1	INGRESO	\N	1	\N	594150.00	Cobro Venta FAC-001-00000030	Card	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	95	\N	1	2026-03-27 13:00:57.39675	2026-03-27 13:00:57.39675	\N	\N	\N
102	1	INGRESO	\N	1	\N	594150.00	Cobro Venta FAC-001-00000031	Card	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	96	\N	1	2026-03-27 23:03:43.414084	2026-03-27 23:03:43.414084	\N	\N	\N
103	1	EGRESO	\N	1	\N	1033.34	Pago de Factura Compra 001-00555555	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	5	1	2026-03-28 08:14:00.518666	2026-03-28 08:14:00.518666	\N	42	\N
104	1	EGRESO	\N	1	\N	80000.00	Pago de Factura Compra 0001-00077	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	5	1	2026-03-28 08:14:25.495818	2026-03-28 08:14:25.495818	\N	41	\N
105	1	INGRESO	\N	6	\N	100.00	Pago Test	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	100	\N	\N	2026-03-28 08:56:56.401003	2026-03-28 08:56:56.401003	\N	\N	\N
106	1	EGRESO	\N	1	\N	1000.00	Pago de Factura Compra 001-005555	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-28 11:11:23.240255	2026-03-28 11:11:23.240255	\N	40	\N
107	1	EGRESO	\N	1	\N	1000.00	Pago de Factura Compra 001-005555	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-28 11:12:41.687614	2026-03-28 11:12:41.687614	\N	40	\N
108	1	EGRESO	\N	1	\N	4048000.00	Pago de Factura Compra 001-005555	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-03-28 11:21:26.94865	2026-03-28 11:21:26.94865	\N	40	\N
109	1	EGRESO	\N	1	\N	1010.00	Pago de Factura Compra 005-007474740	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	5	1	2026-03-28 11:22:20.684848	2026-03-28 11:22:20.684848	\N	38	\N
110	1	EGRESO	\N	1	\N	53334.00	Pago de Factura Compra 001-3333333	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	5	1	2026-03-28 11:23:00.86645	2026-03-28 11:23:00.86645	\N	37	\N
111	1	EGRESO	\N	1	\N	33517.00	Pago masivo a Factura 01-000552	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	5	1	2026-03-28 14:28:07.516037	2026-03-28 14:28:07.516037	\N	26	\N
112	1	EGRESO	\N	1	\N	22941.60	Pago masivo a Factura 5-5555	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	5	1	2026-03-28 14:28:07.516037	2026-03-28 14:28:07.516037	\N	27	\N
113	1	EGRESO	\N	1	\N	5658.00	Pago masivo a Factura 005-007474740	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	5	1	2026-03-28 14:28:07.516037	2026-03-28 14:28:07.516037	\N	38	\N
114	1	INGRESO	\N	1	\N	83960.00	Cobro Venta FAC-001-00000032	Card	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	101	\N	1	2026-04-02 22:32:24.37211	2026-04-02 22:32:24.37211	\N	\N	\N
115	1	INGRESO	\N	1	\N	203080.00	Cobro Venta FAC-001-00000033	Card	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	102	\N	1	2026-04-02 22:32:31.046649	2026-04-02 22:32:31.046649	\N	\N	\N
121	1	INGRESO	\N	1	\N	30000.00	Cobranza a Cliente #3	Transferencia	TR2322233222-665	\N	\N	\N	\N	\N	\N	PENDIENTE	\N	\N	1	2026-04-03 10:38:43.13975	2026-04-03 10:38:43.13975	\N	\N	\N
122	1	INGRESO	\N	1	\N	20000.00	Cobranza a Cliente #3	Transferencia	TR-00552252	\N	\N	\N	\N	\N	\N	PENDIENTE	\N	\N	1	2026-04-03 11:17:54.432952	2026-04-03 11:17:54.432952	\N	\N	\N
123	1	INGRESO	\N	1	\N	100.00	Cobranza a Cliente #3	Efectivo		\N	\N	\N	\N	\N	\N	PENDIENTE	\N	\N	1	2026-04-03 11:36:49.238838	2026-04-03 11:36:49.238838	\N	\N	\N
124	1	INGRESO	\N	1	\N	10000.00	Cobranza a Cliente #3	Transferencia		\N	\N	\N	\N	\N	\N	PENDIENTE	\N	\N	1	2026-04-03 12:45:13.208943	2026-04-03 12:45:13.208943	\N	\N	\N
125	1	INGRESO	\N	1	\N	14606.10	Cobranza a Cliente #3	Efectivo		\N	\N	\N	\N	\N	\N	PENDIENTE	\N	\N	1	2026-04-03 13:03:04.321421	2026-04-03 13:03:04.321421	\N	\N	\N
126	1	EGRESO	\N	1	\N	90785.00	Pago de Factura Compra 0002-0012121	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-04-03 13:06:00.273084	2026-04-03 13:06:00.273084	\N	33	\N
127	1	EGRESO	\N	1	\N	10466500.00	Pago de Factura Compra 001-009999	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-04-03 13:06:08.347601	2026-04-03 13:06:08.347601	\N	34	\N
128	1	EGRESO	\N	1	\N	122210.00	Pago de Factura Compra 001-002587	EFECTIVO	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	\N	2	1	2026-04-03 13:06:17.596677	2026-04-03 13:06:17.596677	\N	30	\N
129	1	INGRESO	\N	1	\N	340552.34	Cobro Venta FAC-001-00000030	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	104	\N	1	2026-04-03 14:56:12.293388	2026-04-03 14:56:12.293388	\N	\N	\N
130	1	INGRESO	\N	1	\N	69454.00	Cobro Venta FAC-001-00000031	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	105	\N	1	2026-04-03 15:26:29.065133	2026-04-03 15:26:29.065133	\N	\N	\N
131	1	INGRESO	\N	1	\N	3000.00	Cobro Venta FAC-001-00000032	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	106	\N	1	2026-04-03 15:41:40.05608	2026-04-03 15:41:40.05608	\N	\N	\N
132	1	INGRESO	\N	1	\N	10890.80	Cobranza a Cliente #3	Efectivo		\N	\N	\N	\N	\N	\N	PENDIENTE	\N	\N	1	2026-04-03 15:43:32.193615	2026-04-03 15:43:32.193615	\N	\N	\N
133	1	INGRESO	\N	1	\N	179.40	Cobranza a Cliente #3	Efectivo		\N	\N	\N	\N	\N	\N	PENDIENTE	\N	\N	1	2026-04-03 17:23:56.025783	2026-04-03 17:23:56.025783	\N	\N	\N
134	1	INGRESO	\N	1	\N	40959.30	Cobranza a Cliente #3	Transferencia		\N	\N	\N	\N	\N	\N	PENDIENTE	\N	\N	1	2026-04-03 19:00:58.268732	2026-04-03 19:00:58.268732	\N	\N	\N
135	1	INGRESO	\N	1	\N	0.10	Cobranza a Cliente #3	Efectivo		\N	\N	\N	\N	\N	\N	PENDIENTE	\N	\N	1	2026-04-03 21:09:46.775801	2026-04-03 21:09:46.775801	\N	\N	\N
136	1	INGRESO	\N	1	\N	120000.00	Cobranza a Cliente #3	Transferencia	TR-555555555	\N	\N	\N	\N	\N	\N	PENDIENTE	\N	\N	1	2026-04-03 21:11:55.126035	2026-04-03 21:11:55.126035	\N	\N	\N
137	1	INGRESO	\N	1	\N	26530.90	Cobranza a Cliente #3	Efectivo		\N	\N	\N	\N	\N	\N	PENDIENTE	\N	\N	1	2026-04-03 21:13:08.360209	2026-04-03 21:13:08.360209	\N	\N	\N
138	1	INGRESO	\N	1	\N	130000.00	Cobranza a Cliente #3	Transferencia	TR-4512120002	\N	\N	\N	\N	\N	\N	PENDIENTE	\N	\N	1	2026-04-03 21:20:55.598811	2026-04-03 21:20:55.598811	\N	\N	\N
139	1	INGRESO	\N	1	\N	165361.00	Cobranza a Cliente #3	Efectivo		\N	\N	\N	\N	\N	\N	PENDIENTE	\N	\N	1	2026-04-03 21:21:22.906829	2026-04-03 21:21:22.906829	\N	\N	\N
140	1	INGRESO	\N	1	\N	10000.00	Cobranza a Cliente #3	Efectivo		\N	\N	\N	\N	\N	\N	PENDIENTE	\N	\N	1	2026-04-03 21:43:23.163215	2026-04-03 21:43:23.163215	\N	\N	\N
141	1	EGRESO	\N	1	\N	-10000.00	Devolución Cobranza #RC-00000013 - error	Efectivo	 [ANULADO]	\N	\N	\N	\N	\N	\N	PENDIENTE	\N	\N	1	2026-04-03 22:03:56.830529	2026-04-03 22:03:56.830529	\N	\N	\N
142	1	EGRESO	\N	1	\N	-165361.00	Devolución Cobranza #RC-00000012 - error	Efectivo	 [ANULADO]	\N	\N	\N	\N	\N	\N	PENDIENTE	\N	\N	1	2026-04-03 22:04:15.862667	2026-04-03 22:04:15.862667	\N	\N	\N
143	1	EGRESO	\N	1	\N	-130000.00	Devolución Cobranza #RC-00000011 - err fc 00039	Transferencia	TR-4512120002 [ANULADO]	\N	\N	\N	\N	\N	\N	PENDIENTE	\N	\N	1	2026-04-03 22:06:30.290596	2026-04-03 22:06:30.290596	\N	\N	\N
147	1	EGRESO	\N	1	\N	-26530.90	Devolución Cobranza #RC-00000010 - err	Efectivo	 [ANULADO]	\N	\N	\N	\N	\N	\N	PENDIENTE	\N	\N	1	2026-04-03 22:23:17.451928	2026-04-03 22:23:17.451928	\N	\N	\N
148	1	INGRESO	\N	1	\N	10000.00	Cobranza a Cliente #3	Efectivo		\N	\N	\N	\N	\N	\N	PENDIENTE	\N	\N	1	2026-04-03 22:23:56.033912	2026-04-03 22:23:56.033912	\N	\N	\N
149	1	INGRESO	\N	1	\N	4231.90	Cobranza a Cliente #3	Efectivo		\N	\N	\N	\N	\N	\N	PENDIENTE	\N	\N	1	2026-04-03 22:24:27.460257	2026-04-03 22:24:27.460257	\N	\N	\N
161	1	EGRESO	\N	1	\N	205000.00	Pago a Proveedor #5	Efectivo		\N	\N	\N	\N	\N	\N	PENDIENTE	\N	5	1	2026-04-04 00:16:45.395137	2026-04-04 00:16:45.395137	\N	\N	\N
162	1	EGRESO	\N	6	\N	92239.30	Pago a Proveedor #5	Transferencia		\N	\N	\N	\N	\N	\N	PENDIENTE	\N	5	1	2026-04-04 00:20:45.800797	2026-04-04 00:20:45.800797	\N	\N	\N
163	1	EGRESO	\N	1	\N	2000000.00	Pago a Proveedor #5	Transferencia	TR-22225555	\N	\N	\N	\N	\N	\N	PENDIENTE	\N	5	1	2026-04-04 01:19:30.190748	2026-04-04 01:19:30.190748	\N	\N	\N
164	1	EGRESO	\N	1	\N	7549807.34	Pago a Proveedor #11	Transferencia		\N	\N	\N	\N	\N	\N	PENDIENTE	\N	11	1	2026-04-04 01:20:20.444516	2026-04-04 01:20:20.444516	\N	\N	\N
165	1	EGRESO	\N	1	\N	591457.00	Pago a Proveedor #5	Transferencia		\N	\N	\N	\N	\N	\N	PENDIENTE	\N	5	1	2026-04-04 01:21:20.442799	2026-04-04 01:21:20.442799	\N	\N	\N
166	1	INGRESO	\N	1	\N	6000000.00	Cobranza a Cliente #3	Efectivo		\N	\N	\N	\N	\N	\N	PENDIENTE	\N	\N	1	2026-04-04 01:32:34.092371	2026-04-04 01:32:34.092371	\N	\N	\N
167	1	INGRESO	\N	1	\N	1131740.00	Cobranza a Cliente #3	Efectivo		\N	\N	\N	\N	\N	\N	PENDIENTE	\N	\N	1	2026-04-04 01:35:38.504053	2026-04-04 01:35:38.504053	\N	\N	\N
168	1	INGRESO	\N	6	\N	500000.00	Cobranza a Cliente #3	Efectivo		\N	\N	\N	\N	\N	\N	PENDIENTE	\N	\N	1	2026-04-04 02:17:40.914307	2026-04-04 02:17:40.914307	\N	\N	\N
169	1	EGRESO	\N	1	\N	2686212.40	Pago a Proveedor #5	Efectivo		\N	\N	\N	\N	\N	\N	PENDIENTE	\N	5	1	2026-04-04 11:19:59.880492	2026-04-04 11:19:59.880492	\N	\N	\N
170	1	INGRESO	\N	1	\N	50000.00	Cobranza a Cliente #3	Efectivo		\N	\N	\N	\N	\N	\N	PENDIENTE	\N	\N	1	2026-04-04 11:22:31.332891	2026-04-04 11:22:31.332891	\N	\N	\N
171	1	INGRESO	\N	1	\N	20328.00	Cobro Venta FAC-001-00000050	Cash	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	127	\N	1	2026-04-04 11:58:08.147594	2026-04-04 11:58:08.147594	\N	\N	\N
172	1	INGRESO	\N	1	\N	10000.00	Cobranza a Cliente #3	Efectivo		\N	\N	\N	\N	\N	\N	PENDIENTE	\N	\N	1	2026-04-04 12:14:01.384322	2026-04-04 12:14:01.384322	\N	\N	\N
173	1	INGRESO	\N	1	\N	20328.00	Cobro Venta REC-001-00000005	MERCADO PAGO QR	\N	\N	\N	\N	\N	\N	\N	CONFIRMADO	128	\N	1	2026-04-04 16:04:54.794281	2026-04-04 16:04:54.794281	\N	\N	\N
\.


--
-- Data for Name: paletas_colores; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.paletas_colores (id, empresa_id, nombre) FROM stdin;
1	1	Primarios
2	1	Pasteles
3	1	Prueba-Color
4	1	COLOR DIEGO
\.


--
-- Data for Name: payment_orders; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.payment_orders (id, empresa_id, order_number, provider_id, created_at, total, data, status) FROM stdin;
1	1	OP-00000001	5	2026-04-04 00:01:50.263605	1000.00	\N	activo
2	1	OP-TEST	1	2026-04-04 00:08:42.846544	100.00	{}	activo
3	1	OP-00000001	5	2026-04-04 00:16:45.395137	205000.00	{"id": 3, "pagos": [{"id": 1775272602196, "monto": 205000, "metodo": "Efectivo", "caja_id": 1, "referencia": "", "caja_nombre": "Caja Principal"}], "total": 205000, "anticipo": 26, "facturas": [{"cc_id": 110, "docnumber": "001-998887", "purchase_id": 50, "monto_aplicado": 204974, "saldo_pendiente_restante": 0}], "proveedor": {"id": 5, "name": "Insumos Gardel SRL", "saldo": "260225.70", "taxid": "20309741936", "total_deuda": "707719.64", "total_pagado": "447493.94"}, "order_number": "OP-00000001"}	activo
4	1	OP-00000002	5	2026-04-04 00:20:45.800797	92239.30	{"id": 4, "pagos": [{"id": 1775272841204, "monto": 92239.3, "metodo": "Transferencia", "caja_id": 6, "referencia": "", "caja_nombre": "Caja Test"}], "total": 92239.3, "anticipo": 1, "facturas": [{"cc_id": 109, "docnumber": "0002-00585545", "purchase_id": 49, "monto_aplicado": 92238.3, "saldo_pendiente_restante": 0}], "proveedor": {"id": 5, "name": "Insumos Gardel SRL", "saldo": "55225.70", "taxid": "20309741936", "total_deuda": "707719.64", "total_pagado": "652493.94"}, "order_number": "OP-00000002"}	activo
5	1	OP-00000003	5	2026-04-04 01:19:30.190748	2000000.00	{"id": 5, "pagos": [{"id": 1775276359155, "monto": 2000000, "metodo": "Transferencia", "caja_id": 1, "referencia": "TR-22225555", "caja_nombre": "Caja Principal"}], "total": 2000000, "anticipo": 0, "facturas": [{"cc_id": 137, "docnumber": "001-000858", "purchase_id": 51, "monto_aplicado": 146449.3999999999, "saldo_pendiente_restante": 591457.0000000001}, {"cc_id": 139, "docnumber": "00012-0212", "purchase_id": 53, "monto_aplicado": 1853550.6, "saldo_pendiente_restante": 0}], "proveedor": {"id": 5, "name": "Insumos Gardel SRL", "saldo": "2554443.40", "taxid": "20309741936", "total_deuda": "3299176.64", "total_pagado": "744733.24"}, "order_number": "OP-00000003"}	activo
6	1	OP-00000004	11	2026-04-04 01:20:20.444516	7549807.34	{"id": 6, "pagos": [{"id": 1775276414522, "monto": 7549807.34, "metodo": "Transferencia", "caja_id": 1, "referencia": "", "caja_nombre": "Caja Principal"}], "total": 7549807.34, "anticipo": 0, "facturas": [{"cc_id": 138, "docnumber": "001-002020001", "purchase_id": 52, "monto_aplicado": 7549807.34, "saldo_pendiente_restante": 0}], "proveedor": {"id": 11, "name": "Informática Insumos", "saldo": "7549807.34", "taxid": "20526354852", "total_deuda": "7549807.34", "total_pagado": "0"}, "order_number": "OP-00000004"}	activo
7	1	OP-00000005	5	2026-04-04 01:21:20.442799	591457.00	{"id": 7, "pagos": [{"id": 1775276471762, "monto": 591457, "metodo": "Transferencia", "caja_id": 1, "referencia": "", "caja_nombre": "Caja Principal"}], "total": 591457, "anticipo": 0, "facturas": [{"cc_id": 137, "docnumber": "001-000858", "purchase_id": 51, "monto_aplicado": 591457, "saldo_pendiente_restante": 0}], "proveedor": {"id": 5, "name": "Insumos Gardel SRL", "saldo": "554443.40", "taxid": "20309741936", "total_deuda": "3299176.64", "total_pagado": "2744733.24"}, "order_number": "OP-00000005"}	activo
8	1	OP-00000006	2	2026-04-04 01:21:40.042602	1756920.00	{"id": 8, "pagos": [], "total": 1756920, "anticipo": 0, "facturas": [{"cc_id": 102, "docnumber": "011-55555", "purchase_id": 48, "monto_aplicado": 1756920, "saldo_pendiente_restante": 0}], "proveedor": {"id": 2, "name": "Proveedor FOSCHIA", "saldo": "-9122575.00", "taxid": "30112233488", "total_deuda": "7867420.00", "total_pagado": "16989995.00"}, "order_number": "OP-00000006"}	activo
9	1	OP-00000007	5	2026-04-04 11:19:59.880492	2686212.40	{"id": 9, "pagos": [{"id": 1775312386650, "monto": 2686212.4, "metodo": "Efectivo", "caja_id": 1, "referencia": "", "caja_nombre": "Caja Principal"}], "total": 2686212.4, "anticipo": 0, "facturas": [{"cc_id": 154, "docnumber": "001-8980002", "purchase_id": 54, "monto_aplicado": 2723226, "saldo_pendiente_restante": 0}], "proveedor": {"id": 5, "name": "Insumos Gardel SRL", "saldo": "2686212.40", "taxid": "20309741936", "deuda_real": "2663239.40", "total_deuda": "6022402.64", "total_pagado": "3336190.24", "saldo_a_favor": "37013.60"}, "order_number": "OP-00000007"}	activo
10	1	OP-00000008	2	2026-04-04 11:36:37.90508	111271.60	{"id": 10, "pagos": [], "total": 111271.6, "anticipo": 0, "facturas": [{"cc_id": 170, "docnumber": "0004-0096", "purchase_id": 55, "monto_aplicado": 111271.6, "saldo_pendiente_restante": 0}], "proveedor": {"id": 2, "name": "Proveedor FOSCHIA", "saldo": "-9011303.40", "taxid": "30112233488", "deuda_real": "0", "total_deuda": "9735611.60", "total_pagado": "18746915.00", "saldo_a_favor": "9122575.00"}, "order_number": "OP-00000008"}	activo
\.


--
-- Data for Name: paymentconditions; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.paymentconditions (id, name, days, description, active, empresa_id) FROM stdin;
1	Contado	0	Pago al momento de la entrega	t	1
2	30 Días	30	Pago a 30 días	t	1
3	60 Días	60	Pago a 60 días	t	1
4	90 Días	90	Pago a 90 días	t	1
\.


--
-- Data for Name: payments; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.payments (id, empresa_id, saleid, method, amount, referencedata) FROM stdin;
1	1	3	Cash	169.40	\N
2	1	4	Cash	254.10	\N
3	1	5	Cash	2395.80	\N
4	1	6	Cash	338.80	\N
5	1	7	Cash	193.60	\N
6	1	8	Cash	387.20	\N
7	1	9	Cash	290.40	\N
8	1	10	Cash	96.80	\N
9	1	11	Cash	605.00	\N
10	1	12	Cash	14374.80	\N
11	1	13	Cash	1343.10	\N
12	1	17	Cash	1258.40	\N
13	1	18	Cash	3872.00	\N
14	1	21	Cash	181.50	\N
15	1	22	Cash	1197.90	\N
16	1	23	Cash	48.40	\N
17	1	24	Cash	847.00	\N
18	1	25	Cash	242.00	\N
19	1	26	Cash	1173.70	\N
20	1	27	Cash	2359.50	\N
21	1	28	Cash	447.70	\N
22	1	29	Cash	181.50	\N
23	1	30	Cash	8869.30	\N
24	1	31	Cash	1197.90	\N
25	1	32	Cash	665.50	\N
26	1	33	Cash	447.70	\N
29	1	36	Cash	1197.90	\N
30	1	37	Cash	665.50	\N
31	1	38	Cash	181.50	\N
32	1	39	Cash	665.50	\N
35	1	42	Cash	990.00	\N
36	1	43	Cash	990.00	\N
37	1	44	Cash	2220.00	\N
38	1	45	Cash	840.00	\N
39	1	46	Cash	1000.00	\N
40	1	47	Cash	266.20	\N
41	1	48	Cash	121.00	\N
42	1	49	Cash	145.20	\N
43	1	50	Cash	242.00	\N
44	1	51	Cash	3194.40	\N
45	1	52	Cash	17923.81	\N
46	1	53	Cash	14653.10	\N
47	1	59	Cash	14653.10	\N
49	1	73	Cash	14653.10	\N
50	1	75	Card	594150.00	\N
51	1	77	Card	594150.00	\N
52	1	78	Card	594150.00	\N
53	1	79	Card	594150.00	\N
54	1	83	Cash	29306.20	\N
55	1	85	Cash	14653.10	\N
56	1	86	Cash	25410.00	\N
57	1	87	Cash	13890.80	\N
58	1	88	Cash	13890.80	\N
59	1	89	Cash	5000.00	\N
60	1	90	Cash	20000.00	\N
61	1	91	Card	594150.00	\N
62	1	92	Cash	20000.00	\N
63	1	93	Cash	43959.30	\N
64	1	95	Card	594150.00	\N
65	1	96	Card	594150.00	\N
66	1	101	Card	83960.00	\N
67	1	102	Card	203080.00	\N
69	1	104	Cash	340552.34	\N
70	1	105	Cash	69454.00	\N
71	1	106	Cash	3000.00	\N
72	1	107	Cash	0.00	\N
73	1	108	Cash	0.00	\N
74	1	109	Cash	0.00	\N
75	1	110	Cash	0.00	\N
76	1	111	Cash	0.00	\N
77	1	112	Cash	0.00	\N
78	1	113	Cash	0.00	\N
79	1	114	Cash	0.00	\N
80	1	115	Cash	0.00	\N
81	1	116	Cash	0.00	\N
82	1	117	Cash	0.00	\N
83	1	118	Cash	0.00	\N
84	1	119	Cash	0.00	\N
85	1	120	Cash	0.00	\N
86	1	122	Cash	0.00	\N
87	1	124	Cash	0.00	\N
88	1	125	Cash	0.00	\N
89	1	126	Cash	0.00	\N
90	1	127	Cash	20328.00	\N
91	1	128	MERCADO PAGO QR	20328.00	\N
\.


--
-- Data for Name: pointsofsale; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.pointsofsale (id, empresa_id, number, name, address, type, isactive) FROM stdin;
1	1	1	Punto de Venta Principal	Av. San Martin 1442	Electronic	t
2	1	2	Punto VTA 2	San Justo 333	Electronic	t
3	1	3	Punto VTA	Av. Peru 132	Electronic	t
\.


--
-- Data for Name: pricehistory; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.pricehistory (id, empresa_id, articleid, datefrom, cost, taxrate, margin, retailprice, currency) FROM stdin;
\.


--
-- Data for Name: pricelists; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.pricelists (id, empresa_id, name, description, active, validfrom, validto, isdefault, type, providerid) FROM stdin;
140	3	Lista General	Lista de precios estándar	t	2026-03-01 19:00:36.908583	\N	f	Sales	\N
141	2	Lista General	Lista de precios base	t	2026-03-01 19:23:04.366561	\N	f	Sales	\N
4	1	Lista Mayorista	Lista mayorista	f	2026-03-01 16:59:30.741058	\N	f	Sales	\N
3	1	Lista Premium	Lista premium	f	2026-03-01 16:59:30.741058	\N	f	Sales	\N
1	1	Lista General	Lista de precios base	t	2026-03-01 16:59:30.741058	\N	f	Sales	\N
283	1	General	\N	t	2026-03-08 00:00:00	\N	f	Purchase	2
517	1	Compra MP	\N	t	2026-03-15 00:00:00	\N	f	Purchase	5
285	1	General2	\N	f	2026-03-08 00:00:00	\N	f	Purchase	\N
\.


--
-- Data for Name: prices; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.prices (id, empresa_id, variantid, price, validfrom, pricelistid, inputid) FROM stdin;
1	1	14	80.00	2026-03-01 15:26:10.940974	1	\N
2	1	15	10.00	2026-03-01 15:26:12.554526	1	\N
3	1	16	20.00	2026-03-01 15:26:13.241119	1	\N
4	1	17	20.00	2026-03-01 15:26:13.952376	1	\N
5	1	18	20.00	2026-03-01 15:26:14.797472	1	\N
6	1	3	990.00	2026-03-01 15:26:19.408321	1	\N
7	1	26	70.00	2026-03-01 15:26:23.948096	1	\N
8	1	34	40.00	2026-03-01 17:09:21.261	1	\N
9	1	37	50.00	2026-03-01 17:09:21.261	1	\N
10	1	41	80.00	2026-03-01 17:09:21.261	1	\N
11	1	45	870.00	2026-03-01 17:09:21.261	1	\N
12	1	49	70.00	2026-03-01 17:09:21.261	1	\N
13	1	53	770.00	2026-03-01 17:09:21.261	1	\N
14	1	26	70.00	2026-03-01 17:09:21.261	1	\N
15	1	34	40.00	2026-03-01 17:09:33.971	1	\N
16	1	37	50.00	2026-03-01 17:09:33.971	1	\N
17	1	41	80.00	2026-03-01 17:09:33.971	1	\N
18	1	45	870.00	2026-03-01 17:09:33.971	1	\N
19	1	49	70.00	2026-03-01 17:09:33.971	1	\N
20	1	53	770.00	2026-03-01 17:09:33.971	1	\N
21	1	26	70.00	2026-03-01 17:09:33.971	1	\N
22	1	34	40.00	2026-03-01 17:14:11.979	1	\N
23	1	37	50.00	2026-03-01 17:14:11.979	1	\N
24	1	41	80.00	2026-03-01 17:14:11.979	1	\N
25	1	45	870.00	2026-03-01 17:14:11.979	1	\N
26	1	49	70.00	2026-03-01 17:14:11.979	1	\N
27	1	53	770.00	2026-03-01 17:14:11.979	1	\N
28	1	26	70.00	2026-03-01 17:14:11.979	1	\N
29	1	34	40.00	2026-03-01 17:25:02.331	1	\N
30	1	37	50.00	2026-03-01 17:25:02.331	1	\N
31	1	41	80.00	2026-03-01 17:25:02.331	1	\N
32	1	45	870.00	2026-03-01 17:25:02.331	1	\N
33	1	49	70.00	2026-03-01 17:25:02.331	1	\N
34	1	53	770.00	2026-03-01 17:25:02.331	1	\N
35	1	32	80.00	2026-03-01 17:25:02.331	1	\N
36	1	26	70.00	2026-03-01 17:25:02.331	1	\N
37	1	29	20.00	2026-03-01 19:24:18.275553	1	\N
38	1	32	80.00	2026-03-01 19:24:23.036	1	\N
39	1	29	20.00	2026-03-01 19:24:23.036	1	\N
40	1	35	10.00	2026-03-01 19:24:23.036	1	\N
41	1	26	70.00	2026-03-01 19:24:23.036	1	\N
42	1	34	40.00	2026-03-01 19:24:23.036	1	\N
43	1	37	50.00	2026-03-01 19:24:23.036	1	\N
44	1	41	80.00	2026-03-01 19:24:23.036	1	\N
45	1	45	870.00	2026-03-01 19:24:23.036	1	\N
46	1	49	70.00	2026-03-01 19:24:23.036	1	\N
47	1	53	770.00	2026-03-01 19:24:23.036	1	\N
48	1	86	120.00	2026-03-02 12:14:09.507	1	\N
49	1	90	130.00	2026-03-02 12:14:09.507	1	\N
50	1	94	150.00	2026-03-02 12:14:09.507	1	\N
51	1	98	160.00	2026-03-02 12:14:09.507	1	\N
52	1	87	170.00	2026-03-02 12:14:09.507	1	\N
53	1	114	330.00	2026-03-02 12:14:25.455	1	\N
54	1	103	340.00	2026-03-02 12:14:25.455	1	\N
55	1	107	350.00	2026-03-02 12:14:25.455	1	\N
56	1	108	360.00	2026-03-02 12:14:25.455	1	\N
57	1	112	370.00	2026-03-02 12:14:25.455	1	\N
58	1	108	360.00	2026-03-02 12:15:20.303	1	\N
59	1	114	330.00	2026-03-02 12:15:20.303	1	\N
60	1	103	340.00	2026-03-02 12:15:20.303	1	\N
61	1	112	370.00	2026-03-02 12:15:20.303	1	\N
62	1	116	40.00	2026-03-02 12:15:20.303	1	\N
63	1	109	50.00	2026-03-02 12:15:20.303	1	\N
64	1	113	60.00	2026-03-02 12:15:20.303	1	\N
65	1	117	40.00	2026-03-02 12:15:20.303	1	\N
66	1	107	350.00	2026-03-02 12:15:20.303	1	\N
67	1	105	40.00	2026-03-02 12:15:25.057656	1	\N
68	1	112	370.00	2026-03-02 12:15:36.45	1	\N
69	1	116	40.00	2026-03-02 12:15:36.45	1	\N
70	1	108	360.00	2026-03-02 12:15:36.45	1	\N
71	1	105	40.00	2026-03-02 12:15:36.45	1	\N
72	1	109	50.00	2026-03-02 12:15:36.45	1	\N
73	1	113	60.00	2026-03-02 12:15:36.45	1	\N
74	1	117	40.00	2026-03-02 12:15:36.45	1	\N
75	1	110	50.00	2026-03-02 12:15:36.45	1	\N
76	1	107	350.00	2026-03-02 12:15:36.45	1	\N
77	1	114	330.00	2026-03-02 12:15:36.45	1	\N
78	1	103	340.00	2026-03-02 12:15:36.45	1	\N
79	1	111	550.00	2026-03-02 12:15:36.45	1	\N
80	1	102	50.00	2026-03-02 12:15:36.45	1	\N
81	1	86	120.00	2026-03-02 12:16:17.859	1	\N
82	1	90	130.00	2026-03-02 12:16:17.859	1	\N
83	1	94	150.00	2026-03-02 12:16:17.859	1	\N
84	1	98	160.00	2026-03-02 12:16:17.859	1	\N
85	1	87	170.00	2026-03-02 12:16:17.859	1	\N
86	1	91	990.00	2026-03-02 12:16:17.859	1	\N
87	1	95	990.00	2026-03-02 12:16:17.859	1	\N
88	1	99	990.00	2026-03-02 12:16:17.859	1	\N
89	1	88	880.00	2026-03-02 12:16:17.859	1	\N
90	1	92	880.00	2026-03-02 12:16:17.859	1	\N
91	1	96	550.00	2026-03-02 12:16:17.859	1	\N
92	1	100	550.00	2026-03-02 12:16:17.859	1	\N
93	1	89	770.00	2026-03-02 12:16:17.859	1	\N
94	1	93	770.00	2026-03-02 12:16:17.859	1	\N
95	1	97	770.00	2026-03-02 12:16:17.859	1	\N
96	1	101	60.00	2026-03-02 12:16:17.859	1	\N
97	1	278	100.00	2026-03-07 14:23:55.14	1	\N
98	1	279	110.00	2026-03-07 14:23:55.14	1	\N
99	1	280	120.00	2026-03-07 14:23:55.14	1	\N
100	1	280	120.00	2026-03-08 11:27:36.672	1	\N
101	1	278	100.00	2026-03-08 11:27:36.672	1	\N
102	1	279	110.00	2026-03-08 11:27:36.672	1	\N
103	1	279	510.00	2026-03-08 20:03:12.914014	1	\N
104	1	279	610.00	2026-03-08 20:03:25.829797	1	\N
105	1	279	620.00	2026-03-08 20:03:49.51581	1	\N
106	1	279	630.00	2026-03-08 20:04:00.211741	1	\N
107	1	279	630.00	2026-03-08 20:04:28.692111	1	\N
108	1	279	650.00	2026-03-08 20:04:36.691806	1	\N
109	1	279	750.00	2026-03-08 20:04:44.990593	1	\N
110	1	279	650.00	2026-03-08 20:06:29.196481	1	\N
111	1	280	2500.00	2026-03-09 13:38:25.161392	1	\N
112	1	278	120.00	2026-03-09 14:24:43.725336	1	\N
113	1	278	130.00	2026-03-09 14:25:04.102746	1	\N
114	1	278	150.00	2026-03-09 14:25:18.538689	1	\N
115	1	280	2900.00	2026-03-09 14:37:33.017973	1	\N
116	1	279	650.00	2026-03-09 14:37:42.57	1	\N
117	1	278	150.00	2026-03-09 14:37:42.57	1	\N
118	1	280	3300.00	2026-03-09 14:37:42.57	1	\N
119	1	280	3334.00	2026-03-09 14:37:53.299636	1	\N
120	1	280	3333.00	2026-03-09 14:38:01.008032	1	\N
121	1	279	650.00	2026-03-21 14:23:27.91	1	\N
122	1	280	3333.00	2026-03-21 14:23:27.91	1	\N
123	1	278	150.00	2026-03-21 14:23:27.91	1	\N
124	1	279	10.00	2026-03-21 18:13:59.868	1	\N
125	1	278	9750.00	2026-03-21 18:13:59.868	1	\N
126	1	280	11245.00	2026-03-21 18:13:59.868	1	\N
127	1	279	0.00	2026-03-21 19:09:30.06	1	\N
128	1	278	9825.00	2026-03-21 19:09:30.06	1	\N
129	1	280	11331.50	2026-03-21 19:09:30.06	1	\N
130	1	279	0.00	2026-03-21 19:09:33.055	1	\N
131	1	278	9825.00	2026-03-21 19:09:33.055	1	\N
132	1	280	11331.50	2026-03-21 19:09:33.055	1	\N
133	1	279	0.00	2026-03-21 19:09:38.921	1	\N
134	1	278	9825.00	2026-03-21 19:09:38.921	1	\N
135	1	280	11331.50	2026-03-21 19:09:38.921	1	\N
136	1	279	0.00	2026-03-21 19:15:26.153	1	\N
137	1	278	9825.00	2026-03-21 19:15:26.153	1	\N
138	1	280	11331.50	2026-03-21 19:15:26.153	1	\N
139	1	279	0.00	2026-03-21 19:15:30.155	1	\N
140	1	278	9825.00	2026-03-21 19:15:30.155	1	\N
141	1	280	11331.50	2026-03-21 19:15:30.155	1	\N
142	1	279	0.00	2026-03-21 19:21:59.801	1	\N
143	1	278	9825.00	2026-03-21 19:21:59.801	1	\N
144	1	280	11331.50	2026-03-21 19:21:59.801	1	\N
145	1	279	26200.00	2026-03-21 19:27:06.093	1	\N
146	1	278	9825.00	2026-03-21 19:27:06.093	1	\N
147	1	280	11331.50	2026-03-21 19:27:06.093	1	\N
148	1	279	28000.00	2026-03-21 21:49:56.328	1	\N
149	1	280	12110.00	2026-03-21 21:49:56.328	1	\N
150	1	278	10500.00	2026-03-21 21:49:56.328	1	\N
151	1	279	11480.00	2026-03-21 23:28:59.298	1	\N
152	1	280	12110.00	2026-03-21 23:28:59.298	1	\N
153	1	278	10500.00	2026-03-21 23:28:59.298	1	\N
154	1	278	10499.97	2026-03-21 23:32:57.038646	1	\N
155	1	279	11480.00	2026-03-21 23:33:12.215	1	\N
156	1	280	12110.00	2026-03-21 23:33:12.215	1	\N
157	1	278	10500.00	2026-03-21 23:33:12.215	1	\N
158	1	279	16800.00	2026-04-04 01:51:36.92	1	\N
159	1	278	14000.00	2026-04-04 01:51:36.92	1	\N
160	1	280	12110.00	2026-04-04 01:51:36.92	1	\N
161	1	41	16220.64	2026-04-04 01:51:51.391	1	\N
162	1	26	14100.00	2026-04-04 01:51:51.391	1	\N
163	1	174	14100.00	2026-04-04 01:51:51.391	1	\N
164	1	29	14100.00	2026-04-04 01:51:51.391	1	\N
165	1	33	14100.00	2026-04-04 01:51:51.391	1	\N
166	1	36	14100.00	2026-04-04 01:51:51.391	1	\N
167	1	175	14100.00	2026-04-04 01:51:51.391	1	\N
168	1	27	14100.00	2026-04-04 01:51:51.391	1	\N
169	1	28	14100.00	2026-04-04 01:51:51.391	1	\N
170	1	34	14100.00	2026-04-04 01:51:51.391	1	\N
171	1	176	14100.00	2026-04-04 01:51:51.391	1	\N
172	1	31	14100.00	2026-04-04 01:51:51.391	1	\N
173	1	53	14100.00	2026-04-04 01:51:51.391	1	\N
174	1	177	14100.00	2026-04-04 01:51:51.391	1	\N
175	1	45	14100.00	2026-04-04 01:51:51.391	1	\N
176	1	35	14100.00	2026-04-04 01:51:51.391	1	\N
177	1	32	14100.00	2026-04-04 01:51:51.391	1	\N
178	1	30	14100.00	2026-04-04 01:51:51.391	1	\N
179	1	37	14100.00	2026-04-04 01:51:51.391	1	\N
180	1	49	14100.00	2026-04-04 01:51:51.391	1	\N
181	1	19	39.00	2026-04-04 01:52:02.133	1	\N
182	1	14	39.00	2026-04-04 01:52:02.133	1	\N
183	1	23	39.00	2026-04-04 01:52:02.133	1	\N
184	1	17	39.00	2026-04-04 01:52:02.133	1	\N
185	1	20	39.00	2026-04-04 01:52:02.133	1	\N
186	1	21	39.00	2026-04-04 01:52:02.133	1	\N
187	1	24	39.00	2026-04-04 01:52:02.133	1	\N
188	1	15	39.00	2026-04-04 01:52:02.133	1	\N
189	1	256	39.00	2026-04-04 01:52:02.133	1	\N
190	1	22	39.00	2026-04-04 01:52:02.133	1	\N
191	1	25	39.00	2026-04-04 01:52:02.133	1	\N
192	1	16	39.00	2026-04-04 01:52:02.133	1	\N
193	1	65	39.00	2026-04-04 01:52:02.133	1	\N
194	1	61	39.00	2026-04-04 01:52:02.133	1	\N
195	1	57	39.00	2026-04-04 01:52:02.133	1	\N
196	1	69	39.00	2026-04-04 01:52:02.133	1	\N
197	1	18	39.00	2026-04-04 01:52:02.133	1	\N
198	1	254	39.00	2026-04-04 01:52:02.133	1	\N
199	1	255	39.00	2026-04-04 01:52:02.133	1	\N
200	1	257	4500.60	2026-04-04 01:52:02.133	1	\N
\.


--
-- Data for Name: production_order_items; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.production_order_items (id, empresa_id, order_id, recipeid, qty_requested, qty_produced, cost_estimated, cost_real, createdat) FROM stdin;
76	1	47	13	1.000	\N	3200.00	\N	2026-03-14 20:56:40.980978
78	1	49	12	1.000	1.000	900.00	1440.00	2026-03-14 20:56:40.980978
77	1	48	11	1.000	1.000	2300.00	3764.00	2026-03-14 20:56:40.980978
79	1	50	11	1.000	\N	3764.00	\N	2026-03-14 21:31:55.455299
82	1	53	16	1.000	1.000	554.00	554.00	2026-03-14 21:55:38.976186
81	1	52	17	1.000	1.000	1108.00	1108.00	2026-03-14 21:55:38.976186
80	1	51	18	1.000	1.000	1662.00	6162.00	2026-03-14 21:55:38.976186
85	1	56	16	1.000	1.000	554.00	554.00	2026-03-15 16:18:14.314752
84	1	55	17	1.000	1.000	1108.00	1108.00	2026-03-15 16:18:14.314752
83	1	54	18	1.000	1.000	1662.00	6162.00	2026-03-15 16:18:14.314752
88	1	59	16	1.000	1.000	554.00	554.00	2026-03-15 17:14:40.142873
87	1	58	17	1.000	1.000	1108.00	1108.00	2026-03-15 17:14:40.142873
86	1	57	18	1.000	1.000	1662.00	6162.00	2026-03-15 17:14:40.142873
90	1	61	17	1.000	1.000	1112.00	1112.00	2026-03-15 18:00:53.09168
91	1	62	16	1.000	1.000	4554.00	4554.00	2026-03-15 18:00:53.09168
89	1	60	18	1.000	1.000	5681.00	10181.00	2026-03-15 18:00:53.09168
92	1	63	13	1.000	1.000	6021.00	12104.00	2026-03-15 18:04:07.464548
94	1	65	17	2.000	2.000	2224.00	2224.00	2026-03-15 18:04:51.486813
95	1	66	16	2.000	2.000	9108.00	9108.00	2026-03-15 18:04:51.486813
93	1	64	18	2.000	2.000	11362.00	20362.00	2026-03-15 18:04:51.486813
97	1	68	17	4.000	4.000	4448.00	4448.00	2026-03-15 19:22:28.929558
98	1	69	16	4.000	4.000	18216.00	18216.00	2026-03-15 19:22:28.929558
96	1	67	18	4.000	4.000	22724.00	40724.00	2026-03-15 19:22:28.929558
101	1	72	16	1.000	1.000	4554.00	4554.00	2026-03-17 23:07:03.561298
100	1	71	17	1.000	1.000	1608.00	1608.00	2026-03-17 23:07:03.561298
99	1	70	18	1.000	1.000	6462.00	10962.00	2026-03-17 23:07:03.561298
104	1	75	16	1.000	1.000	4554.00	4554.00	2026-03-18 00:05:18.286798
103	1	74	17	1.000	1.000	1608.00	1608.00	2026-03-18 00:05:18.286798
102	1	73	18	1.000	1.000	6462.00	10962.00	2026-03-18 00:05:18.286798
107	1	78	12	1.000	1.000	1840.00	2740.00	2026-03-18 19:17:32.990318
106	1	77	11	1.000	1.000	5364.00	8364.00	2026-03-18 19:17:32.990318
105	1	76	13	1.000	1.000	7604.00	18004.00	2026-03-18 19:17:32.990318
109	1	80	11	1.000	1.000	8364.00	8364.00	2026-03-21 09:15:12.495837
110	1	81	12	1.000	1.000	2740.00	2740.00	2026-03-21 09:15:12.495837
108	1	79	13	1.000	1.000	11504.00	11504.00	2026-03-21 09:15:12.495837
111	1	82	18	1.000	\N	3462.00	\N	2026-03-25 18:25:32.937098
112	1	82	17	1.000	\N	2208.00	\N	2026-03-25 18:25:32.937098
113	1	82	16	1.000	\N	954.00	\N	2026-03-25 18:25:32.937098
124	1	87	12	1.000	1.000	2740.00	2740.00	2026-03-25 20:19:14.426875
123	1	87	13	1.000	1.000	11504.00	11504.00	2026-03-25 20:19:14.426875
125	1	88	11	1.000	1.000	8364.00	8364.00	2026-03-25 20:19:59.91984
126	1	89	13	3.000	\N	34512.00	\N	2026-03-25 21:11:05.725631
127	1	89	12	3.000	\N	8220.00	\N	2026-03-25 21:11:05.725631
114	1	83	18	50.000	50.000	173100.00	143100.00	2026-03-25 18:26:27.448564
115	1	83	17	50.000	50.000	110400.00	110400.00	2026-03-25 18:26:27.448564
116	1	83	16	50.000	50.000	47700.00	47700.00	2026-03-25 18:26:27.448564
117	1	84	18	6.000	6.000	20772.00	20772.00	2026-03-25 20:07:33.657594
120	1	85	12	5.000	5.000	13700.00	13700.00	2026-03-25 20:08:55.00208
118	1	85	13	5.000	5.000	57520.00	49520.00	2026-03-25 20:08:55.00208
119	1	85	11	5.000	5.000	41820.00	41820.00	2026-03-25 20:08:55.00208
122	1	86	12	1.000	1.000	2740.00	2740.00	2026-03-25 20:12:19.795701
121	1	86	13	1.000	1.000	11504.00	11504.00	2026-03-25 20:12:19.795701
128	1	90	13	3.000	\N	34512.00	\N	2026-03-25 21:25:45.533211
129	1	90	12	3.000	\N	8220.00	\N	2026-03-25 21:25:45.533211
130	1	91	13	3.000	\N	34512.00	\N	2026-03-25 22:10:14.91431
131	1	91	12	3.000	\N	8220.00	\N	2026-03-25 22:10:14.91431
134	1	94	12	6.000	6.000	16440.00	16440.00	2026-03-25 22:18:15.764667
133	1	93	11	2.000	2.000	16728.00	16728.00	2026-03-25 22:18:15.764667
132	1	92	13	6.000	6.000	69024.00	69024.00	2026-03-25 22:18:15.764667
137	1	97	12	1.000	1.000	2740.00	2740.00	2026-03-25 23:55:50.407042
136	1	96	11	1.000	1.000	8364.00	8364.00	2026-03-25 23:55:50.407042
135	1	95	13	1.000	1.000	11504.00	11504.00	2026-03-25 23:55:50.407042
139	1	99	11	1.000	1.000	8364.00	8364.00	2026-03-28 18:43:34.774229
140	1	100	12	1.000	1.000	2740.00	2740.00	2026-03-28 18:43:34.774229
138	1	98	13	1.000	1.000	11504.00	11504.00	2026-03-28 18:43:34.774229
142	1	102	11	1.000	1.000	8364.00	8364.00	2026-03-29 13:51:12.029754
143	1	103	12	1.000	1.000	2740.00	2740.00	2026-03-29 13:51:12.029754
141	1	101	13	1.000	1.000	11504.00	11504.00	2026-03-29 13:51:12.029754
144	1	104	13	1.000	\N	11504.00	\N	2026-03-29 15:58:31.47215
146	1	106	12	1.000	1.000	2740.00	2740.00	2026-03-29 15:58:31.47215
145	1	105	11	1.000	1.000	8364.00	8364.00	2026-03-29 15:58:31.47215
147	1	107	13	1.000	1.000	11504.00	11504.00	2026-04-02 23:01:24.709929
\.


--
-- Data for Name: production_orders; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.production_orders (id, empresa_id, recipeid, qty_requested, qty_produced, cost_estimated, cost_real, status, notes, created_by, createdat, completedat, warehouse_origin_id, warehouse_wip_id, warehouse_dest_id, parent_order_id, labels_printed, quality_approved) FROM stdin;
89	1	\N	\N	\N	42732.00	\N	Cancelada	\N	1	2026-03-25 21:11:05.725631	\N	\N	\N	\N	\N	f	f
49	1	\N	\N	\N	900.00	1440.00	Completada	\N	1	2026-03-14 20:56:40.980978	2026-03-14 21:30:16.315868	\N	\N	\N	47	f	f
48	1	\N	\N	\N	2300.00	3764.00	Completada	\N	1	2026-03-14 20:56:40.980978	2026-03-14 21:30:45.147987	\N	\N	\N	47	f	f
50	1	\N	\N	\N	3764.00	\N	Cancelada	\N	1	2026-03-14 21:31:55.455299	\N	\N	\N	\N	47	f	f
47	1	\N	\N	\N	3200.00	\N	Cancelada	\N	1	2026-03-14 20:56:40.980978	\N	\N	\N	\N	\N	f	f
72	1	\N	\N	\N	4554.00	4554.00	Completada	\N	1	2026-03-17 23:07:03.561298	2026-03-17 23:08:02.508344	\N	\N	\N	70	f	f
53	1	\N	\N	\N	554.00	554.00	Completada	\N	1	2026-03-14 21:55:38.976186	2026-03-14 21:58:00.742431	\N	\N	\N	51	f	f
71	1	\N	\N	\N	1608.00	1608.00	Completada	\N	1	2026-03-17 23:07:03.561298	2026-03-17 23:08:04.432006	\N	\N	\N	70	f	f
52	1	\N	\N	\N	1108.00	1108.00	Completada	\N	1	2026-03-14 21:55:38.976186	2026-03-14 22:17:18.622961	\N	\N	\N	51	f	f
90	1	\N	\N	\N	42732.00	\N	Cancelada	\N	1	2026-03-25 21:25:45.533211	\N	\N	\N	\N	\N	f	f
51	1	\N	\N	\N	1662.00	6162.00	Completada	\N	1	2026-03-14 21:55:38.976186	2026-03-14 22:17:40.050205	\N	\N	\N	\N	f	f
70	1	\N	\N	\N	6462.00	10962.00	Completada	\N	1	2026-03-17 23:07:03.561298	2026-03-17 23:39:54.733947	\N	\N	\N	\N	f	f
56	1	\N	\N	\N	554.00	554.00	Completada	\N	1	2026-03-15 16:18:14.314752	2026-03-15 16:19:06.228685	\N	\N	\N	54	f	f
55	1	\N	\N	\N	1108.00	1108.00	Completada	\N	1	2026-03-15 16:18:14.314752	2026-03-15 16:19:16.324908	\N	\N	\N	54	f	f
54	1	\N	\N	\N	1662.00	6162.00	Completada	\N	1	2026-03-15 16:18:14.314752	2026-03-15 17:14:10.489158	\N	\N	\N	\N	f	f
91	1	\N	\N	\N	42732.00	\N	Cancelada	\N	1	2026-03-25 22:10:14.91431	\N	\N	\N	\N	\N	f	f
75	1	\N	\N	\N	4554.00	4554.00	Completada	\N	1	2026-03-18 00:05:18.286798	2026-03-18 00:05:27.050569	\N	\N	\N	73	f	f
59	1	\N	\N	\N	554.00	554.00	Completada	\N	1	2026-03-15 17:14:40.142873	2026-03-15 17:15:36.353402	\N	\N	\N	57	f	f
58	1	\N	\N	\N	1108.00	1108.00	Completada	\N	1	2026-03-15 17:14:40.142873	2026-03-15 17:15:46.300855	\N	\N	\N	57	f	f
74	1	\N	\N	\N	1608.00	1608.00	Completada	\N	1	2026-03-18 00:05:18.286798	2026-03-18 00:05:33.393975	\N	\N	\N	73	f	f
57	1	\N	\N	\N	1662.00	6162.00	Completada	\N	1	2026-03-15 17:14:40.142873	2026-03-15 17:15:58.499402	\N	\N	\N	\N	f	f
61	1	\N	\N	\N	1112.00	1112.00	Completada	\N	1	2026-03-15 18:00:53.09168	2026-03-15 18:02:19.894761	\N	\N	\N	60	f	f
62	1	\N	\N	\N	4554.00	4554.00	Completada	\N	1	2026-03-15 18:00:53.09168	2026-03-15 18:02:22.839118	\N	\N	\N	60	f	f
73	1	\N	\N	\N	6462.00	10962.00	Completada	\N	1	2026-03-18 00:05:18.286798	2026-03-18 00:05:39.438204	\N	\N	\N	\N	f	f
60	1	\N	\N	\N	5681.00	10181.00	Completada	\N	1	2026-03-15 18:00:53.09168	2026-03-15 18:03:01.995214	\N	\N	\N	\N	f	f
63	1	\N	\N	\N	6021.00	12104.00	Completada	\N	1	2026-03-15 18:04:07.464548	2026-03-15 18:04:26.898783	\N	\N	\N	\N	f	f
65	1	\N	\N	\N	2224.00	2224.00	Completada	\N	1	2026-03-15 18:04:51.486813	2026-03-15 18:05:22.467547	\N	\N	\N	64	f	f
66	1	\N	\N	\N	9108.00	9108.00	Completada	\N	1	2026-03-15 18:04:51.486813	2026-03-15 18:05:34.373211	\N	\N	\N	64	f	f
94	1	\N	\N	\N	16440.00	16440.00	Completada	\N	1	2026-03-25 22:18:15.764667	2026-03-25 22:19:11.526302	\N	\N	\N	92	f	f
78	1	\N	\N	\N	1840.00	2740.00	Completada	\N	1	2026-03-18 19:17:32.990318	2026-03-18 19:22:18.159957	\N	\N	\N	76	f	f
64	1	\N	\N	\N	11362.00	20362.00	Completada	\N	1	2026-03-15 18:04:51.486813	2026-03-15 18:16:56.233272	\N	\N	\N	\N	f	f
77	1	\N	\N	\N	5364.00	8364.00	Completada	\N	1	2026-03-18 19:17:32.990318	2026-03-18 19:22:23.512859	\N	\N	\N	76	f	f
68	1	\N	\N	\N	4448.00	4448.00	Completada	\N	1	2026-03-15 19:22:28.929558	2026-03-15 19:23:21.597014	\N	\N	\N	67	f	f
69	1	\N	\N	\N	18216.00	18216.00	Completada	\N	1	2026-03-15 19:22:28.929558	2026-03-15 19:23:35.409361	\N	\N	\N	67	f	f
93	1	\N	\N	\N	16728.00	16728.00	Completada	\N	1	2026-03-25 22:18:15.764667	2026-03-25 22:19:33.542675	\N	\N	\N	92	f	f
76	1	\N	\N	\N	7604.00	18004.00	Completada	\N	1	2026-03-18 19:17:32.990318	2026-03-18 19:22:41.673353	\N	\N	\N	\N	f	f
67	1	\N	\N	\N	22724.00	40724.00	Completada	\N	1	2026-03-15 19:22:28.929558	2026-03-15 19:23:48.143421	\N	\N	\N	\N	f	f
80	1	\N	\N	\N	8364.00	8364.00	Completada	\N	1	2026-03-21 09:15:12.495837	2026-03-21 09:15:38.502682	\N	\N	\N	79	f	f
102	1	\N	\N	\N	8364.00	8364.00	Completada	\N	1	2026-03-29 13:51:12.029754	2026-03-29 13:51:43.152788	\N	\N	\N	101	f	f
81	1	\N	\N	\N	2740.00	2740.00	Completada	\N	1	2026-03-21 09:15:12.495837	2026-03-21 09:15:45.987139	\N	\N	\N	79	f	f
92	1	\N	\N	\N	69024.00	69024.00	Completada	\N	1	2026-03-25 22:18:15.764667	2026-03-25 22:20:13.342345	\N	\N	\N	\N	f	f
79	1	\N	\N	\N	11504.00	11504.00	Completada	\N	1	2026-03-21 09:15:12.495837	2026-03-21 09:15:56.709048	\N	\N	\N	\N	f	f
82	1	\N	\N	\N	6624.00	\N	Cancelada	\N	1	2026-03-25 18:25:32.937098	\N	\N	\N	\N	\N	f	f
83	1	\N	\N	\N	331200.00	301200.00	Completada	\N	1	2026-03-25 18:26:27.448564	2026-03-25 18:36:59.844992	\N	\N	\N	\N	f	f
84	1	\N	\N	\N	20772.00	20772.00	Completada	\N	1	2026-03-25 20:07:33.657594	2026-03-25 20:08:32.300709	\N	\N	\N	\N	f	f
103	1	\N	\N	\N	2740.00	2740.00	Completada	\N	1	2026-03-29 13:51:12.029754	2026-03-29 14:00:21.708922	\N	\N	\N	101	f	f
85	1	\N	\N	\N	113040.00	105040.00	Completada	\N	1	2026-03-25 20:08:55.00208	2026-03-25 20:11:37.455513	\N	\N	\N	\N	f	f
86	1	\N	\N	\N	14244.00	14244.00	Completada	\N	1	2026-03-25 20:12:19.795701	2026-03-25 20:12:47.829784	\N	\N	\N	\N	f	f
97	1	\N	\N	\N	2740.00	2740.00	Completada	\N	1	2026-03-25 23:55:50.407042	2026-03-26 00:30:21.712366	\N	\N	\N	95	f	f
96	1	\N	\N	\N	8364.00	8364.00	Completada	\N	1	2026-03-25 23:55:50.407042	2026-03-26 00:30:25.467912	\N	\N	\N	95	f	f
87	1	\N	\N	\N	14244.00	14244.00	Completada	\N	1	2026-03-25 20:19:14.426875	2026-03-25 20:20:20.431525	\N	\N	\N	\N	f	f
88	1	\N	\N	\N	8364.00	8364.00	Completada	\N	1	2026-03-25 20:19:59.91984	2026-03-25 20:20:27.804913	\N	\N	\N	\N	f	f
107	1	\N	\N	\N	11504.00	11504.00	Completada	\N	1	2026-04-02 23:01:24.709929	2026-04-02 23:49:58.495641	\N	\N	\N	\N	t	f
95	1	\N	\N	\N	11504.00	11504.00	Completada	\N	1	2026-03-25 23:55:50.407042	2026-03-26 00:30:43.493946	\N	\N	\N	\N	f	f
101	1	\N	\N	\N	11504.00	11504.00	Completada	\N	1	2026-03-29 13:51:12.029754	2026-03-29 14:01:12.956794	\N	\N	\N	\N	t	f
99	1	\N	\N	\N	8364.00	8364.00	Completada	\N	1	2026-03-28 18:43:34.774229	2026-03-29 10:30:25.72529	\N	\N	\N	98	f	f
100	1	\N	\N	\N	2740.00	2740.00	Completada	\N	1	2026-03-28 18:43:34.774229	2026-03-29 10:30:28.436773	\N	\N	\N	98	f	f
98	1	\N	\N	\N	11504.00	11504.00	Completada	\N	1	2026-03-28 18:43:34.774229	2026-03-29 10:30:40.299505	\N	\N	\N	\N	f	f
106	1	\N	\N	\N	2740.00	2740.00	Completada	\N	1	2026-03-29 15:58:31.47215	2026-03-29 15:59:31.914941	\N	\N	\N	104	t	f
105	1	\N	\N	\N	8364.00	8364.00	Completada	\N	1	2026-03-29 15:58:31.47215	2026-03-29 16:06:50.23336	\N	\N	\N	104	t	f
104	1	\N	\N	\N	11504.00	\N	Cancelada	\N	1	2026-03-29 15:58:31.47215	\N	\N	\N	\N	\N	f	f
\.


--
-- Data for Name: production_sectors; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.production_sectors (id, empresa_id, name, type, base_cost, code, description, active, updatedat, expense_type, default_approver_id, accounting_account, default_approver_role_id) FROM stdin;
7	1	Produccion	Interno	0.00	PRO	Agrupa todos los costos de fabricación de la empresa.	t	2026-03-28 23:08:57.368999	Directo	\N	300	\N
10	1	SOPORTE IT	Interno	0.00	ITSOP	Área de soporte IT	t	2026-03-29 09:57:48.888433	Indirecto	1	102.105.01	1
6	1	Sistemas	Interno	0.00	SIS	Sistemas IT	t	2026-03-29 09:57:56.520236	Indirecto	1	102.105	1
9	1	Secado Prenda	Interno	0.00	SEC	El centro de costo específico donde se imputa el gasto.	t	2026-03-29 09:58:05.963145	Directo	\N	300.301.05	1
12	1	Planta Tortugas	Interno	0.00	PLTA2	\N	t	2026-03-29 09:58:15.15855	Directo	1	300.2	5
8	1	Planta Pacheco	Interno	0.00	PLTA1	Identifica el edificio o línea de montaje específica.	t	2026-03-29 09:58:25.420339	Directo	\N	300.301	5
5	1	EXTERNO LAVADO	Interno	0.00	SEC-EXTERNOL	\N	t	2026-03-29 09:58:35.33643	Directo	\N	300.302	4
4	1	Ensamblado Frontal y lateral	Interno	0.00	SEC-ENSAMBLA	\N	t	2026-03-29 09:58:42.878352	Directo	\N	300.303	5
3	1	Corte	Interno	0.00	SEC-SECD	\N	t	2026-03-29 09:58:48.490306	Directo	\N	300.304	1
11	1	Administracion	Interno	0.00	ADM	Administración	t	2026-03-29 09:58:53.926857	Indirecto	1	100	4
\.


--
-- Data for Name: provider_prices; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.provider_prices (id, empresa_id, providerid, variantid, price, validfrom, notes, input_id) FROM stdin;
1	1	2	280	2000	2026-03-08 11:31:31.987008	Factura 2-7841	\N
2	1	2	279	500	2026-03-08 19:44:18.422391	Factura 17-77777	\N
3	1	2	278	100	2026-03-08 20:18:28.528325	Factura 8-33227	\N
4	1	2	279	550	2026-03-08 20:39:39.000957	Factura 11-9898988	\N
5	1	2	279	66660	2026-03-10 13:44:11.639377	Factura 2-899989	\N
8	1	5	\N	222	2026-03-14 21:28:19.321003	Factura 01-000552 (Insumo)	1
9	1	5	\N	332	2026-03-14 21:28:19.321003	Factura 01-000552 (Insumo)	2
10	1	5	\N	632	2026-03-18 19:21:55.381968	Factura 5-5555 (Insumo)	2
11	1	2	279	100	2026-03-21 10:04:23.865244	Factura 	\N
12	1	2	279	0	2026-03-21 10:53:59.151612	Remito de Recepción 001-005212	\N
13	1	2	278	10	2026-03-21 11:27:27.537612	Remito de Recepción 001-00847555	\N
14	1	2	278	10000	2026-03-21 11:31:09.483513	Factura 001-00120	\N
15	1	2	278	1000	2026-03-21 11:34:34.600606	Remito de Recepción 002-0088787	\N
16	1	2	278	1000	2026-03-21 11:35:43.102649	Factura 001-002587	\N
17	1	2	280	3000	2026-03-21 11:37:17.825129	Remito de Recepción 002-0052432	\N
18	1	2	278	6000	2026-03-21 11:47:01.888871	Remito de Recepción 0002-00874521	\N
19	1	2	280	3000	2026-03-21 11:52:14.312226	Factura 001-00121	\N
20	1	2	278	7500	2026-03-21 14:19:14.794406	Recepción 001-00545 - Landed: $8500.00	\N
21	1	2	278	6000	2026-03-21 14:19:44.731577	Factura 	\N
22	1	2	280	8650	2026-03-21 17:42:24.223246	Recepción 002-009653 - Landed: $8660.00	\N
23	1	2	278	7500	2026-03-21 17:52:37.334196	Factura 0002-0012121	\N
24	1	2	280	8650	2026-03-21 17:53:17.647945	Factura 001-009999	\N
25	1	2	279	8200	2026-03-21 21:52:05.328571	Recepción 002-0051020 - Landed: $8200.00	\N
26	1	2	279	8200	2026-03-21 21:53:08.289473	Factura 001-008525	\N
27	1	2	279	50000	2026-03-25 17:51:59.787017	Factura 001-00999666	\N
28	1	2	278	10000	2026-03-27 09:54:28.327627	Recepción 005-009999 - Landed: $10000.00	\N
29	1	2	278	10000	2026-03-27 09:56:01.848862	Factura 	\N
30	1	2	278	10000	2026-03-27 09:57:16.067338	Factura 001-005555	\N
31	1	2	279	12000	2026-03-28 14:35:59.16008	Recepción 005-00055544 - Landed: $12000.00	\N
32	1	5	\N	9000	2026-04-04 01:08:57.576646	Recepción 002-0025100 (Insumo) - Landed: $9000.00	1
33	1	5	\N	98000	2026-04-04 01:08:57.576646	Recepción 002-0025100 (Insumo) - Landed: $98000.00	2
34	1	5	\N	1500	2026-04-04 02:01:57.572589	Recepción 004-00521 (Insumo) - Landed: $1500.00	1
35	1	5	\N	1600	2026-04-04 02:01:57.572589	Recepción 004-00521 (Insumo) - Landed: $1600.00	2
36	1	2	\N	7600	2026-04-04 11:35:16.35394	Recepción 005-0032311 (Insumo) - Landed: $7600.00	5
\.


--
-- Data for Name: providerclassifications; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.providerclassifications (id, name, description, active, empresa_id) FROM stdin;
1	Insumos	Proveedores de materia prima e insumos	t	1
2	Servicios	Proveedores de servicios	t	1
3	Manufactura	Proveedores de manufactura	t	1
4	Logística	Proveedores de logística y transporte	t	1
5	Tecnología	Proveedores de tecnología y software	t	1
\.


--
-- Data for Name: providercontacts; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.providercontacts (id, providerid, name, phone, email, notes, createdat, empresa_id) FROM stdin;
5	4	Juan Perez3	011-4321-1111	juan@proveedorintegral.com.ar	Responsable de ventas	2026-02-21 23:12:48.657491	1
38	1	Juan Carlos	114455444	juan	juan@locale.com	2026-03-07 20:19:46.24772	1
39	1	uric	01150228311	lsplacona@gmail.com	3232323232 ggffggfgf	2026-03-07 20:19:46.251544	1
43	2	Juan Perez	011-4321-1111	juan@proveedorintegral.com.ar	Responsable de ventas	2026-03-07 21:33:13.025704	1
44	2	Maria Garcia	011-4321-2222	maria@proveedorintegral.com.ar	Atencion al cliente	2026-03-07 21:33:13.026919	1
45	2	TalleColor	0111550228311	lsplacona@gmail.com	\N	2026-03-07 21:33:13.027508	1
46	5	leandro	1150228311	lsplacona@gmail.com	vendedor	2026-03-28 21:08:12.55029	1
48	11	Juan Carlos	115245454	lsplacona@gmail.com	ventas	2026-03-28 23:30:43.686623	1
\.


--
-- Data for Name: providers; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.providers (id, empresa_id, taxid, name, legalname, ivacondition, grossincome, address, addressstreet, addressnumber, addressfloor, addressdept, addresscity, addresspostalcode, addressprovince, addresscountry, email, phone, mobile, fax, website, classification, paymentcondition, pricelist, logo, anniversarydate, observations, accountbalance, active, createdat, updatedat) FROM stdin;
1	1	30112233445	Proveedor Demo	DEMO SA	Responsable Inscripto	123232222	Bergantin Independencia 1474 1 2	Bergantin Independencia	1474	1	2	Pilar	1628	Buenos Aires	Argentina	lsplacona@gmail.com	0111550228311	1150228544	\N	www.locale.com.ar	Insumos	Contado	Lista Mayorista	data:image/png;base64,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	\N	Proveedor externo mayorista	0.00	t	2026-03-01 15:06:26.533937	2026-03-07 20:19:46.205078
2	1	30112233488	Proveedor FOSCHIA	DEMO SA	Responsable Inscripto	54545454	Bergantin Independencia 1474 1 2	Bergantin Independencia	1474	1	2	Pilar	1628	Buenos Aires	Argentina	panlito@foschia.com	\N	1150228544	\N	www.locale.com.ar	Insumos	Contado	Lista Premium	\N	\N	\N	0.00	t	2026-03-07 20:31:36.727577	2026-03-07 21:33:13.019417
3	1	30-11223344-5	Proveedor Demo	DEMO SA	Responsable Inscripto	\N	Calle Falsa 123	\N	\N	\N	\N	\N	\N	\N	Argentina	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0.00	f	2026-03-07 21:51:38.951376	2026-03-07 21:59:36.087285
6	1	30641546573	Taller de Lavado Tela	\N	Monotributista	\N	Hipolito Yrigoyen 2421 2421	Hipolito Yrigoyen	2421	\N	\N	PIlar	1629	Provincia de Buenos Aires	Argentina	dplacona@outlook.es	115430222	\N	\N	\N	Servicios	\N	\N	data:application/octet-stream;base64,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EAXdlvmFtfVC89pdnYdpI2RzGQNZIHgsdlOYNcBrY8nFS6LO6aVvBNjIMFmEzJqt7gCLSSZm9YWNxZWRES23sERFFEREBERAREQEREBERBAbV7I020zfhRllA6srfWb4HvN8D7rcVyqrwjFOj6QyROcYuckYzRuH+6w+qfb7iu6IRddMfUs4+GbNubYB0rQVQDa2IxO067AXsJ7cvrM/e9qveH19Nirc0EkMrSBfIQ7hwDhx07CoDHejqgxclwYYJD+NDZoJ8WEFp8gfFUev6Ka2idmpp4pLcDcwv93EfvBa1hl1wnMdj3be6ON+HO97+2+t183Tc2bK3Pa2awvbsvxt4Lio/wCo8H0/xpA9k4/qX3/rjHKf12P/AG6Yj6mhPpX4sPJ2kQtH4rdQRwHAm5HsuSfehgYSHZW5hoDYXA7AeS4sdtscqfUZJ+xTE/W0r4YdosZ0PpoB7SIB/Sn0r808nXcUxSlwoE1EsMYOvXIBcRw6vFx0HLkqDj/SxFTgtoYs51+EkGRgvzDPWdr25feovDuiaqqjmqZ4o78ct5Xn2k2F/G5V5wHYCgwUhwjM0o/Hms8g9rW2DW+0C/imsMe+TmubYfs5ie3cgmne5sR4SyizQOyGIWv7rDxXWNmNl6bZpmWFt3kdeR2r3+08h4DRTSLOXqW8LJoREXNoREQEREBERAREQEREBERAREQEREBERAREQF9uviIPt18REBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERB//Z	\N	\N	0.00	t	2026-03-25 18:13:19.69583	2026-03-25 18:14:28.023209
10	1	20123456789	Proveedor Test	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	Argentina	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0.00	t	2026-03-28 08:56:56.401003	2026-03-28 08:56:56.401003
5	1	20309741936	Insumos Gardel SRL	\N	Monotributista	121212	Corbera Unificada 123 123	Corbera Unificada	123	\N	\N	Lujan	1629	Provincia de Buenos Aires	Argentina	lplacona@bedtime.com.ar	0111550228311	\N	\N	\N	Insumos	Contado	Lista General	data:image/png;base64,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	\N	\N	0.00	t	2026-03-14 21:02:28.285349	2026-03-28 21:08:12.509967
11	1	20526354852	Informática Insumos	\N	Monotributista	\N	Bartolomé mitre 1400 1400	Bartolomé mitre	1400	\N	\N	capital federal	2100	Buenos Aires	Argentina	lsplacona@gmail.com	1152225251	\N	\N	www.informaticasa.com.ar	Tecnología	\N	\N	data:image/webp;base64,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	2026-03-28	\N	0.00	t	2026-03-28 23:25:37.57726	2026-03-28 23:30:43.661863
\.


--
-- Data for Name: purchase_order_items; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.purchase_order_items (id, poid, empresa_id, variantid, input_id, description, quantity, received_qty, unit_price, iva_rate, linetotal) FROM stdin;
6	3	1	278	\N	Buzo BRNX (fluor NL)	1.00	1.00	10.00	21.00	10.00
3	1	1	278	\N	Buzo BRNX (fluor NL)	101.00	101.00	1000.00	21.00	101000.00
4	2	1	280	\N	Buzo BRNX (fluor NXL)	31.00	31.00	3000.00	21.00	93000.00
7	4	1	278	\N	Buzo BRNX (fluor NL)	10.00	9.00	6000.00	21.00	60000.00
8	5	1	278	\N	Buzo BRNX (fluor NL)	1.00	1.00	7500.00	21.00	7500.00
9	6	1	280	\N	Buzo BRNX (fluor NXL)	1000.00	1000.00	8650.00	21.00	8650000.00
10	7	1	279	\N	Buzo BRNX (fluor NS)	50.00	50.00	8200.00	21.00	410000.00
14	10	1	\N	1	Tela Roja BK1	100.00	100.00	222.00	21.00	22200.00
15	10	1	\N	2	Hilo Rojo BK1	100.00	100.00	632.00	21.00	63200.00
16	11	1	\N	2	Hilo Rojo BK1	200.00	200.00	632.00	21.00	126400.00
17	11	1	\N	1	Tela Roja BK1	200.00	200.00	222.00	21.00	44400.00
19	13	1	\N	2	Hilo Rojo BK1	1.00	1.00	632.00	21.00	632.00
20	13	1	\N	1	Tela Roja BK1	1.00	1.00	222.00	21.00	222.00
18	12	1	278	\N	Buzo BRNX (fluor NL)	500.00	500.00	10000.00	21.00	5000000.00
21	14	1	\N	2	Hilo Rojo BK1	100.00	100.00	632.00	21.00	63200.00
22	19	1	279	\N	Buzo BRNX (fluor NS)	100.00	100.00	12000.00	21.00	1200000.00
27	22	1	\N	\N	tv 1232 red tv	1.00	1.00	34333.00	21.00	34333.00
33	28	1	\N	1	Tela Roja BK1	100.00	100.00	8500.00	21.00	850000.00
34	28	1	\N	2	Hilo Rojo BK1	120.00	120.00	9500.00	21.00	1140000.00
23	20	1	\N	2	Hilo Rojo BK1	30.00	30.00	1500.00	21.00	45000.00
24	20	1	\N	1	Tela Roja BK1	10.00	10.00	1800.00	21.00	18000.00
25	21	1	\N	\N	Mouse	10.00	10.00	5000.00	21.00	50000.00
26	21	1	\N	\N	teclado	15.00	15.00	6000.00	21.00	90000.00
36	30	1	\N	1	Tela Roja BK1	20.00	20.00	25200.00	21.00	504000.00
32	27	1	\N	\N	mouse inalámbrico	6.00	6.00	8520.00	21.00	51120.00
35	29	1	\N	\N	teclado inalambrico	15.00	15.00	1500.00	21.00	22500.00
28	23	1	\N	\N	servidor dell 1425	2.00	2.00	2500000.00	21.00	5000000.00
29	24	1	\N	\N	switch 48ports	1.00	1.00	8000.00	21.00	8000.00
31	26	1	\N	\N	Telacod + Mouse ligitech	10.00	10.00	4500.00	21.00	45000.00
30	25	1	\N	\N	router 14 rtf	2.00	2.00	15000.00	21.00	30000.00
37	31	1	\N	1	Tela Roja BK1	10.00	10.00	9000.00	21.00	90000.00
38	32	1	\N	2	Hilo Rojo BK1	12.00	12.00	98000.00	21.00	1176000.00
39	33	1	\N	1	Tela Roja BK1	600.00	600.00	1500.00	21.00	900000.00
40	33	1	\N	2	Hilo Rojo BK1	600.00	600.00	1600.00	21.00	960000.00
41	34	1	\N	5	FRENTE-LOGO-SE	10.00	10.00	7600.00	21.00	76000.00
\.


--
-- Data for Name: purchase_orders; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.purchase_orders (id, empresa_id, providerid, ordernumber, docdate, delivery_date, status, notes, total_neto, total_iva, total_final, created_at, user_id, quote_request_id) FROM stdin;
3	1	2	OC-000003	2026-03-21	2026-03-22	Received		10.00	2.10	12.10	2026-03-21 11:12:46.768159	\N	\N
1	1	2	OC-000001	2026-03-21	2026-04-01	Received	Compra de buzos	101000.00	21210.00	122210.00	2026-03-21 10:42:52.171323	\N	\N
2	1	2	OC-000002	2026-03-21	2026-03-22	Received	info	93000.00	19530.00	112530.00	2026-03-21 11:06:41.801046	\N	\N
4	1	2	OC-000004	2026-03-21	2026-03-24	Received		60000.00	12600.00	72600.00	2026-03-21 11:46:32.571396	\N	\N
5	1	2	OC-000005	2026-03-21	2026-03-20	Received		7500.00	1575.00	9075.00	2026-03-21 13:40:00.882173	\N	\N
6	1	2	OC-000006	2026-03-21	\N	Received	BUzos Fluor, suma Stock	8650000.00	1816500.00	10466500.00	2026-03-21 17:41:43.058603	1	\N
7	1	2	OC-000007	2026-03-22	\N	Received	testeo costos	410000.00	86100.00	496100.00	2026-03-21 21:51:22.562503	1	\N
10	1	5	OC-000008	2026-03-25	\N	Received		85400.00	17934.00	103334.00	2026-03-25 18:29:08.131497	1	\N
11	1	5	OC-000009	2026-03-25	\N	Received		170800.00	35868.00	206668.00	2026-03-25 19:15:09.140954	1	\N
13	1	5	OC-000011	2026-03-27	2026-03-31	Received		854.00	179.34	1033.34	2026-03-27 09:51:30.334817	1	\N
12	1	2	OC-000010	2026-03-27	2026-03-31	Received		5000000.00	1050000.00	6050000.00	2026-03-27 09:50:22.878798	1	\N
14	1	5	OC-000012	2026-03-27	\N	Received		63200.00	13272.00	76472.00	2026-03-27 12:53:34.444904	1	\N
18	1	10	OC-TEST-003	2026-03-28	\N	Pending	\N	0.00	0.00	100.00	2026-03-28 08:56:56.401003	\N	\N
19	1	2	OC-000001	2026-03-28	2026-03-30	Received		1200000.00	252000.00	1452000.00	2026-03-28 14:35:29.397382	1	\N
22	1	11	OC-000004	2026-03-29	\N	Received		0.00	0.00	34333.00	2026-03-29 01:01:38.538813	1	\N
28	1	5	OC-000010	2026-04-03	\N	Received		0.00	0.00	1990000.00	2026-04-03 09:32:11.287829	1	27
20	1	5	OC-000002	2026-03-28	\N	Received		0.00	0.00	63000.00	2026-03-28 20:53:13.428714	1	\N
21	1	5	OC-000003	2026-03-28	\N	Received		0.00	0.00	140000.00	2026-03-28 21:38:09.257926	1	\N
30	1	5	OC-000012	2026-04-04	\N	Received		0.00	0.00	504000.00	2026-04-04 00:22:16.943308	1	29
27	1	11	OC-000009	2026-04-03	\N	Received		0.00	0.00	51120.00	2026-04-03 09:04:27.07346	1	25
29	1	11	OC-000011	2026-04-03	\N	Received		0.00	0.00	22500.00	2026-04-03 09:33:25.10117	1	28
23	1	11	OC-000005	2026-03-29	\N	Received		0.00	0.00	5000000.00	2026-03-29 01:23:21.888909	1	\N
24	1	11	OC-000006	2026-03-29	\N	Received		0.00	0.00	8000.00	2026-03-29 09:02:15.654069	1	\N
26	1	11	OC-000008	2026-03-29	\N	Received		0.00	0.00	45000.00	2026-03-29 10:10:02.575091	1	23
25	1	11	OC-000007	2026-03-29	\N	Received		0.00	0.00	30000.00	2026-03-29 09:18:00.656056	1	22
31	1	5	OC-000013	2026-04-04	\N	Received		0.00	0.00	90000.00	2026-04-04 01:07:55.841009	1	30
32	1	5	OC-000014	2026-04-04	\N	Received		0.00	0.00	1176000.00	2026-04-04 01:08:09.768069	1	31
33	1	5	OC-000015	2026-04-04	\N	Received		0.00	0.00	1860000.00	2026-04-04 02:01:23.174838	1	32
34	1	2	OC-000016	2026-04-04	\N	Received		0.00	0.00	76000.00	2026-04-04 11:33:26.827274	1	33
\.


--
-- Data for Name: purchaseitems; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.purchaseitems (id, purchaseid, empresa_id, description, quantity, unitprice, ivarate, ivaamount, linetotal, variantid, receivedquantity, input_id) FROM stdin;
1	3	1	Buzo BRNX (fluor NL)	1000.00	440.00	21.00	92400.00	532400.00	278	0.00	\N
2	3	1	Buzo BRNX (fluor NS)	99.00	550.00	21.00	11434.50	65884.50	279	0.00	\N
3	3	1	Buzo BRNX (fluor NXL)	99.00	660.00	21.00	13721.40	79061.40	280	0.00	\N
5	4	1	PANTALONES (Rojo M)	14.00	110.00	21.00	323.40	1863.40	108	14.00	\N
4	4	1	PANTALONES (ver XL)	14.00	220.00	21.00	646.80	3726.80	117	14.00	\N
6	5	1	Buzo BRNX (fluor NXL)	1000.00	277.00	21.00	58170.00	335170.00	280	1000.00	\N
12	11	1	Buzo BRNX (fluor NS)	199.00	100.00	21.00	4179.00	24079.00	279	0.00	\N
14	13	1	PANTALONES (ver XL)	10.00	880.00	21.00	1848.00	10648.00	117	10.00	\N
16	15	1	PANTALONES (ver XL)	1000.00	500.00	21.00	105000.00	605000.00	117	1000.00	\N
15	14	1	Buzo BRNX (fluor NS)	14.00	220.00	21.00	646.80	3726.80	279	14.00	\N
17	16	1	Buzo BRNX (fluor NXL)	10.00	9990.00	21.00	20979.00	120879.00	280	10.00	\N
18	17	1	Buzo BRNX (fluor NXL)	1000.00	1010.00	21.00	212100.00	1222100.00	280	1000.00	\N
19	18	1	Buzo BRNX (fluor NXL)	1000.00	2000.00	21.00	420000.00	2420000.00	280	1000.00	\N
20	19	1	Buzo BRNX (fluor NS)	9000.00	500.00	21.00	945000.00	5445000.00	279	9000.00	\N
21	20	1	Buzo BRNX (fluor NL)	1000.00	100.00	21.00	21000.00	121000.00	278	1000.00	\N
22	21	1	Buzo BRNX (fluor NS)	1000.00	550.00	21.00	115500.00	665500.00	279	1000.00	\N
68	55	1	FRENTE-LOGO-SE	10.00	7600.00	21.00	13190.08	91960.00	\N	10.00	\N
23	22	1	Buzo BRNX (fluor NS)	2.00	66660.00	21.00	27997.20	161317.20	279	2.00	\N
27	26	1	Tela Roja BK1	50.00	222.00	21.00	2331.00	13431.00	\N	50.00	1
28	26	1	Hilo Rojo BK1	50.00	332.00	21.00	3486.00	20086.00	\N	50.00	2
29	27	1	Hilo Rojo BK1	30.00	632.00	21.00	3981.60	22941.60	\N	30.00	2
31	29	1	Buzo BRNX (fluor NL)	1.00	10000.00	21.00	2100.00	12100.00	278	1.00	\N
32	30	1	Buzo BRNX (fluor NL)	101.00	1000.00	21.00	21210.00	122210.00	278	101.00	\N
33	31	1	Buzo BRNX (fluor NXL)	31.00	3000.00	21.00	19530.00	112530.00	280	31.00	\N
34	32	1	Buzo BRNX (fluor NL)	9.00	6000.00	21.00	11340.00	65340.00	278	9.00	\N
35	33	1	Buzo BRNX (fluor NL)	1.00	7500.00	21.00	1575.00	9075.00	278	1.00	\N
36	34	1	Buzo BRNX (fluor NXL)	1000.00	8650.00	21.00	1816500.00	10466500.00	280	1000.00	\N
37	35	1	Buzo BRNX (fluor NS)	50.00	8200.00	21.00	86100.00	496100.00	279	50.00	\N
38	36	1	Buzo BRNX (fluor NS)	1.00	50000.00	21.00	10500.00	60500.00	279	1.00	\N
39	37	1	Tela Roja BK1	100.00	222.00	21.00	4662.00	26862.00	\N	100.00	\N
40	37	1	Hilo Rojo BK1	100.00	632.00	21.00	13272.00	76472.00	\N	100.00	\N
41	38	1	Hilo Rojo BK1	200.00	632.00	21.00	26544.00	152944.00	\N	200.00	\N
42	38	1	Tela Roja BK1	200.00	222.00	21.00	9324.00	53724.00	\N	200.00	\N
44	40	1	Buzo BRNX (fluor NL)	500.00	10000.00	21.00	1050000.00	6050000.00	278	500.00	\N
45	41	1	Hilo Rojo BK1	100.00	632.00	21.00	13272.00	76472.00	\N	100.00	\N
46	42	1	Hilo Rojo BK1	1.00	632.00	21.00	132.72	764.72	\N	1.00	\N
47	42	1	Tela Roja BK1	1.00	222.00	21.00	46.62	268.62	\N	1.00	\N
52	48	1	Buzo BRNX (fluor NS)	100.00	12000.00	21.00	208264.46	1452000.00	\N	100.00	\N
53	49	1	Hilo Rojo BK1	30.00	1500.00	21.00	7809.92	54450.00	\N	30.00	\N
54	49	1	Tela Roja BK1	10.00	1800.00	21.00	3123.97	21780.00	\N	10.00	\N
55	50	1	Mouse	10.00	5000.00	21.00	8677.69	60500.00	\N	10.00	\N
56	50	1	teclado	15.00	6000.00	21.00	15619.83	108900.00	\N	15.00	\N
57	51	1	Tela Roja BK1	20.00	25200.00	21.00	87471.07	609840.00	\N	20.00	\N
58	52	1	mouse inalámbrico	6.00	8520.00	21.00	8872.07	61855.20	\N	6.00	\N
59	52	1	teclado inalambrico	15.00	1500.00	21.00	3904.96	27225.00	\N	15.00	\N
60	52	1	servidor dell 1425	2.00	2500000.00	21.00	867768.60	6050000.00	\N	2.00	\N
61	52	1	switch 48ports	1.00	8000.00	21.00	1388.43	9680.00	\N	1.00	\N
62	52	1	Telacod + Mouse ligitech	10.00	4500.00	21.00	7809.92	54450.00	\N	10.00	\N
63	52	1	router 14 rtf	2.00	15000.00	21.00	5206.61	36300.00	\N	2.00	\N
64	53	1	Tela Roja BK1	10.00	9000.00	21.00	15619.83	108900.00	\N	10.00	\N
65	53	1	Hilo Rojo BK1	12.00	98000.00	21.00	204099.17	1422960.00	\N	12.00	\N
66	54	1	Tela Roja BK1	600.00	1500.00	21.00	156198.35	1089000.00	\N	600.00	\N
67	54	1	Hilo Rojo BK1	600.00	1600.00	21.00	166611.57	1161600.00	\N	600.00	\N
\.


--
-- Data for Name: purchases; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.purchases (id, empresa_id, providerid, doctype, docnumber, docdate, netovalue, ivavalue, impinterno, percepcioniva, percepcioniibb, total, notes, created_at, pricelistid, remitonumber, deliverytype, linkedremitoid, user_id, tipo_documento_id, parent_purchase_id, is_rectificativa, source_order_id) FROM stdin;
1	1	2	Factura A	1-251252	2026-03-07	10000.00	0.00	0.00	2100.00	0.00	12100.00		2026-03-07 20:46:10.005299	\N	\N	Inmediata	\N	\N	\N	\N	f	\N
2	1	2	Factura A	1-85252	2026-03-07	10000.00	2100.00	0.00	0.00	0.00	12100.00		2026-03-07 20:59:45.221517	\N	\N	Inmediata	\N	\N	\N	\N	f	\N
3	1	2	Factura A	1-525255	2026-03-08	559790.00	117555.90	0.00	0.00	0.00	677345.90		2026-03-07 21:35:19.108343	3	2-25	Inmediata	\N	\N	\N	\N	f	\N
4	1	1	Factura A	1-2545	2026-03-08	4620.00	970.20	0.00	0.00	0.00	5590.20		2026-03-07 21:48:46.277173	4	011-853	Posterior	\N	\N	\N	\N	f	\N
5	1	2	Factura A	8-232541	2026-03-08	277000.00	58170.00	0.00	0.00	0.00	335170.00		2026-03-07 21:57:55.378639	4	82-254	Posterior	\N	\N	\N	\N	f	\N
48	1	2	Factura A	011-55555	2026-04-04	1452000.00	304920.00	0.00	0.00	0.00	1756920.00		2026-04-03 22:55:21.265633	\N	\N	Inmediata	19	1	\N	\N	f	\N
11	1	2	Factura A	1825552	2026-03-08	19900.00	4179.00	0.00	0.00	0.00	24079.00	Vinculado a Remito Manual #1-1231. 	2026-03-08 00:06:35.109545	4	1-1231	Inmediata	3	\N	\N	\N	f	\N
13	1	1	Factura A	88888888888	2026-03-08	8800.00	1848.00	0.00	0.00	0.00	10648.00	Vinculado a Remito Manual #1-777. 	2026-03-08 00:34:19.706206	3	1-777	Inmediata	4	\N	\N	\N	f	\N
14	1	2	Factura A	1-98799	2026-03-08	3080.00	646.80	0.00	0.00	0.00	3726.80		2026-03-08 10:48:19.427965	4	1-2562	Posterior	\N	\N	\N	\N	f	\N
15	1	1	Factura A	1-8547	2026-03-08	500000.00	105000.00	0.00	0.00	0.00	605000.00		2026-03-08 10:49:46.859624	4	2-9898	Inmediata	\N	\N	\N	\N	f	\N
16	1	2	Factura A	1-8877	2026-03-08	99900.00	20979.00	0.00	0.00	0.00	120879.00		2026-03-08 11:26:29.334295	1	5-9888	Inmediata	\N	\N	\N	\N	f	\N
17	1	2	Factura A	2-9898	2026-03-08	1010000.00	212100.00	0.00	0.00	0.00	1222100.00		2026-03-08 11:28:55.921788	4	5-6969	Inmediata	\N	\N	\N	\N	f	\N
18	1	2	Factura A	2-7841	2026-03-08	2000000.00	420000.00	0.00	0.00	0.00	2420000.00		2026-03-08 11:31:31.987008	4	5-3254	Inmediata	\N	\N	\N	\N	f	\N
19	1	2	Factura A	17-77777	2026-03-08	4500000.00	945000.00	0.00	0.00	0.00	5445000.00		2026-03-08 19:44:18.422391	4	20-55522	Inmediata	\N	\N	\N	\N	f	\N
20	1	2	Factura A	8-33227	2026-03-08	100000.00	21000.00	0.00	0.00	0.00	121000.00		2026-03-08 20:18:28.528325	283	5-898989898	Posterior	\N	\N	\N	\N	f	\N
21	1	2	Factura A	11-9898988	2026-03-08	550000.00	115500.00	0.00	0.00	0.00	665500.00		2026-03-08 20:39:39.000957	283	5-63654	Inmediata	\N	\N	\N	\N	f	\N
22	1	2	Factura A	2-899989	2026-03-10	133320.00	27997.20	0.00	0.00	0.00	161317.20		2026-03-10 13:44:11.639377	283	2-5555	Posterior	\N	\N	\N	\N	f	\N
26	1	5	Factura A	01-000552	2026-03-15	27700.00	5817.00	0.00	0.00	0.00	33517.00		2026-03-14 21:28:19.321003	285	02-000544	Inmediata	\N	\N	\N	\N	f	\N
27	1	5	Factura A	5-5555	2026-03-18	18960.00	3981.60	0.00	0.00	0.00	22941.60		2026-03-18 19:21:55.381968	517	6-90999	Inmediata	\N	\N	\N	\N	f	\N
29	1	2	Factura A	001-00120	2026-03-21	10000.00	2100.00	0.00	0.00	0.00	12100.00	Vinculado a Remito Manual #001-00847555. 	2026-03-21 11:31:09.483513	285	001-00847555	Inmediata	7	\N	\N	\N	f	\N
30	1	2	Factura A	001-002587	2026-03-21	101000.00	21210.00	0.00	0.00	0.00	122210.00	Vinculado a Remito Manual #002-0088787. 	2026-03-21 11:35:43.102649	285	002-0088787	Inmediata	8	\N	\N	\N	f	\N
31	1	2	Factura A	001-00121	2026-03-21	93000.00	19530.00	0.00	0.00	0.00	112530.00	Vinculado a Remito Manual #002-0052432. 	2026-03-21 11:52:14.312226	285	002-0052432	Inmediata	9	\N	\N	\N	f	\N
32	1	2	Factura A		2026-03-21	54000.00	11340.00	0.00	0.00	0.00	65340.00	Vinculado a Remito Manual #0002-00874521. 	2026-03-21 14:19:44.731577	285	0002-00874521	Inmediata	10	\N	\N	\N	f	\N
33	1	2	Factura A	0002-0012121	2026-03-21	7500.00	1575.00	0.00	0.00	0.00	9075.00	Vinculado a Remito Manual #001-00545. 	2026-03-21 17:52:37.334196	285	001-00545	Inmediata	11	1	\N	\N	f	\N
34	1	2	Factura A	001-009999	2026-03-21	8650000.00	1816500.00	0.00	0.00	0.00	10466500.00	Vinculado a Remito Manual #002-009653. 	2026-03-21 17:53:17.647945	285	002-009653	Inmediata	12	1	\N	\N	f	\N
35	1	2	Factura A	001-008525	2026-03-22	410000.00	86100.00	0.00	0.00	0.00	496100.00	Vinculado a Remito Manual #002-0051020. 	2026-03-21 21:53:08.289473	285	002-0051020	Inmediata	13	1	\N	\N	f	\N
36	1	2	Factura A	001-00999666	2026-03-25	50000.00	10500.00	0.00	0.00	0.00	60500.00		2026-03-25 17:51:59.787017	285	\N	Inmediata	\N	1	\N	\N	f	\N
37	1	5	Factura A	001-3333333	2026-03-25	85400.00	17934.00	0.00	0.00	0.00	103334.00	Vinculado a Remito Manual #005-0002. 	2026-03-25 18:30:00.67036	517	005-0002	Inmediata	14	1	\N	\N	f	\N
38	1	5	Factura A	005-007474740	2026-03-25	170800.00	35868.00	0.00	0.00	0.00	206668.00	Vinculado a Remito Manual #001-222222. 	2026-03-25 19:16:08.222676	517	001-222222	Inmediata	15	1	\N	\N	f	\N
40	1	2	Factura A	001-005555	2026-03-27	5000000.00	1050000.00	0.00	0.00	0.00	6050000.00	Vinculado a Remito Manual #005-009999. 	2026-03-27 09:57:16.067338	285	005-009999	Inmediata	17	1	\N	\N	f	\N
41	1	5	Factura A	0001-00077	2026-03-27	63200.00	13272.00	0.00	0.00	0.00	76472.00	Vinculado a Remito Manual #0007-00988. 	2026-03-27 12:55:13.236089	517	0007-00988	Inmediata	18	1	\N	\N	f	\N
42	1	5	Factura A	001-00555555	2026-03-28	854.00	179.34	0.00	0.00	0.00	1033.34	Vinculado a Remito Manual #005-000556565. 	2026-03-28 08:13:17.679003	517	005-000556565	Inmediata	16	1	\N	\N	f	\N
49	1	5	Factura A	0002-00585545	2026-04-04	76230.00	16008.30	0.00	0.00	0.00	92238.30		2026-04-03 23:50:59.010261	\N	\N	Inmediata	22	1	\N	\N	f	\N
50	1	5	Factura A	001-998887	2026-04-04	169400.00	35574.00	0.00	0.00	0.00	204974.00		2026-04-03 23:56:24.794488	\N	\N	Inmediata	23	1	\N	\N	f	\N
51	1	5	Factura A	001-000858	2026-04-04	609840.00	128066.40	0.00	0.00	0.00	737906.40		2026-04-04 00:23:25.01457	\N	\N	Inmediata	24	1	\N	\N	f	\N
52	1	11	Factura A	001-002020001	2026-04-04	6239510.20	1310297.14	0.00	0.00	0.00	7549807.34		2026-04-04 00:43:42.480979	\N	\N	Inmediata	25	1	\N	\N	f	\N
53	1	5	Factura A	00012-0212	2026-04-04	1531860.00	321690.60	0.00	0.00	0.00	1853550.60		2026-04-04 01:11:39.338696	\N	\N	Inmediata	26	1	\N	\N	f	\N
54	1	5	Factura A	001-8980002	2026-04-04	2250600.00	472626.00	0.00	0.00	0.00	2723226.00		2026-04-04 02:03:27.530493	\N	\N	Inmediata	27	1	\N	\N	f	\N
55	1	2	Factura A	0004-0096	2026-04-04	91960.00	19311.60	0.00	0.00	0.00	111271.60		2026-04-04 11:35:53.985272	\N	\N	Inmediata	28	1	\N	\N	f	\N
\.


--
-- Data for Name: quote_details; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.quote_details (id, request_id, variant_id, input_id, description, quantity, is_stock, category_id, provider_id, price_unit) FROM stdin;
17	22	\N	\N	router 14 rtf	2.00	f	\N	\N	\N
18	23	\N	\N	Telacod + Mouse ligitech	10.00	f	\N	\N	\N
20	25	\N	\N	mouse inalámbrico	6.00	f	\N	\N	\N
22	27	\N	1	Tela Roja BK1	100.00	t	\N	\N	\N
23	27	\N	2	Hilo Rojo BK1	120.00	t	\N	\N	\N
24	28	\N	\N	teclado inalambrico	15.00	f	\N	\N	\N
25	29	\N	1	Tela Roja BK1	20.00	t	\N	\N	\N
26	30	\N	1	Tela Roja BK1	10.00	t	\N	\N	\N
27	31	\N	2	Hilo Rojo BK1	12.00	t	\N	\N	\N
28	32	\N	1	Tela Roja BK1	600.00	t	\N	\N	\N
29	32	\N	2	Hilo Rojo BK1	600.00	t	\N	\N	\N
30	33	\N	5	FRENTE-LOGO-SE	10.00	t	\N	\N	\N
\.


--
-- Data for Name: quote_item_prices; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.quote_item_prices (id, detail_id, provider_id, price_unit, delivery_days, created_at, status) FROM stdin;
23	17	11	15000.00	1	2026-03-29 09:17:27.733824	recibido
24	18	11	4500.00	1	2026-03-29 10:00:18.326922	recibido
26	20	11	8520.00	1	2026-04-03 09:02:49.814523	recibido
28	22	5	8500.00	1	2026-04-03 09:23:33.668184	recibido
29	23	5	9500.00	1	2026-04-03 09:23:33.670703	recibido
30	24	11	1500.00	1	2026-04-03 09:32:57.248329	recibido
31	25	5	25200.00	\N	2026-04-04 00:22:13.549683	manual
32	26	5	9000.00	\N	2026-04-04 01:07:52.5452	manual
33	27	5	98000.00	\N	2026-04-04 01:08:06.952995	manual
34	28	5	1500.00	\N	2026-04-04 02:01:11.491885	manual
35	29	5	1600.00	\N	2026-04-04 02:01:11.510983	manual
36	30	2	7600.00	\N	2026-04-04 11:33:16.398576	manual
\.


--
-- Data for Name: quote_offers; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.quote_offers (id, request_id, provider_id, price_unit, delivery_days, is_selected) FROM stdin;
\.


--
-- Data for Name: quote_requests; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.quote_requests (id, empresa_id, solicitud_nro, fecha_creacion, fecha_validez, status, notes, user_id_solicitante, sector_id, tipo_destino, prioridad, purchase_order_id) FROM stdin;
22	1	000010	2026-03-29 09:17:11.060533	2026-03-29	Adjudicado		1	10	Consumo	Media	\N
23	1	000011	2026-03-29 10:00:03.960986	2026-03-29	Adjudicado		1	10	Consumo	Media	26
25	1	000013	2026-04-03 09:02:06.597056	2026-04-03	Adjudicado		1	10	Consumo	Media	27
27	1	000014	2026-04-03 09:22:59.149338	2026-04-03	Adjudicado		1	7	Reposicion	Media	28
28	1	000015	2026-04-03 09:32:44.983115	2026-04-03	Adjudicado		1	10	Consumo	Media	29
29	1	000016	2026-04-04 00:21:33.578903	2026-04-04	Adjudicado		1	7	Reposicion	Media	30
30	1	000017	2026-04-04 01:07:00.445376	2026-04-04	Adjudicado		1	7	Reposicion	Media	31
31	1	000018	2026-04-04 01:07:15.974603	2026-04-04	Adjudicado		1	7	Reposicion	Media	32
32	1	000019	2026-04-04 02:00:50.149892	2026-04-04	Adjudicado		1	7	Reposicion	Critica	33
33	1	000020	2026-04-04 11:32:58.461939	2026-04-04	Adjudicado		1	7	Reposicion	Media	34
\.


--
-- Data for Name: receipts; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.receipts (id, empresa_id, receipt_number, customer_id, created_at, total, data, status, cancelled_at, cancelled_by, cancellation_reason) FROM stdin;
1	1	RC-00000001	3	2026-04-03 11:36:49.238838	100.00	{"id": 1, "pagos": [{"id": 1775227005353, "monto": 100, "metodo": "Efectivo", "caja_id": 1, "referencia": "", "caja_nombre": "Caja Principal"}], "total": 100, "cliente": {"id": 3, "name": "Cliente"}, "anticipo": 0, "facturas": [{"cc_id": 23, "sale_id": 90, "docnumber": "FAC-001-00000027", "monto_aplicado": 100, "saldo_pendiente_restante": 646.8000000000102}], "receipt_number": "RC-00000001"}	activo	\N	\N	\N
2	1	RC-00000002	3	2026-04-03 12:45:13.208943	10000.00	{"id": 2, "pagos": [{"id": 1775231108958, "monto": 10000, "metodo": "Transferencia", "caja_id": 1, "referencia": "", "caja_nombre": "Caja Principal"}], "total": 10000, "cliente": {"id": 3, "name": "Cliente"}, "anticipo": 0, "facturas": [{"cc_id": 30, "sale_id": 92, "docnumber": "FAC-001-00000028", "monto_aplicado": 10000, "saldo_pendiente_restante": 13959.3}], "receipt_number": "RC-00000002"}	activo	\N	\N	\N
3	1	RC-00000003	3	2026-04-03 13:03:04.321421	14606.10	{"id": 3, "pagos": [{"id": 1775232174400, "monto": 14606.1, "metodo": "Efectivo", "caja_id": 1, "referencia": "", "caja_nombre": "Caja Principal"}], "total": 14606.1, "cliente": {"id": 3, "name": "Cliente"}, "anticipo": 0, "facturas": [{"cc_id": 64, "sale_id": null, "docnumber": null, "monto_aplicado": 14606.099999999991, "saldo_pendiente_restante": 0}], "receipt_number": "RC-00000003"}	activo	\N	\N	\N
4	1	RC-00000004	3	2026-04-03 15:43:32.193615	10890.80	{"id": 4, "pagos": [{"id": 1775241790682, "monto": 10890.8, "metodo": "Efectivo", "caja_id": 1, "referencia": "", "caja_nombre": "Caja Principal"}], "total": 10890.8, "cliente": {"id": 3, "name": "Cliente"}, "anticipo": 0, "facturas": [{"cc_id": 64, "sale_id": null, "docnumber": null, "monto_aplicado": 10890.8, "saldo_pendiente_restante": 0.00000000012005330063402653}], "receipt_number": "RC-00000004"}	activo	\N	\N	\N
5	1	RC-00000005	3	2026-04-03 17:23:56.025783	179.40	{"id": 5, "pagos": [{"id": 1775247822954, "monto": 179.4, "metodo": "Efectivo", "caja_id": 1, "referencia": "", "caja_nombre": "Caja Principal"}], "total": 179.4, "cliente": {"id": 3, "name": "Cliente"}, "anticipo": 0, "facturas": [{"cc_id": 81, "sale_id": 110, "docnumber": "REC-001-00000004", "monto_aplicado": 179.40000000014334, "saldo_pendiente_restante": 0}], "receipt_number": "RC-00000005"}	activo	\N	\N	\N
6	1	RC-00000006	3	2026-04-03 19:00:58.268732	40959.30	{"id": 6, "pagos": [{"id": 1775253648291, "monto": 40959.3, "metodo": "Transferencia", "caja_id": 1, "referencia": "", "caja_nombre": "Caja Principal"}], "total": 40959.3, "cliente": {"id": 3, "name": "Cliente"}, "anticipo": 0, "facturas": [{"cc_id": 84, "sale_id": 112, "docnumber": "FAC-001-00000037", "monto_aplicado": 40959.300000000105, "saldo_pendiente_restante": 0}], "receipt_number": "RC-00000006"}	activo	\N	\N	\N
7	1	RC-00000007	3	2026-04-03 19:01:41.800222	0.00	{"id": 7, "pagos": [], "total": 0.00000000009458744898438454, "cliente": {"id": 3, "name": "Cliente"}, "anticipo": 0, "facturas": [{"cc_id": 84, "sale_id": 112, "docnumber": "FAC-001-00000037", "monto_aplicado": 0.00000000009458744898438454, "saldo_pendiente_restante": 0}], "receipt_number": "RC-00000007"}	activo	\N	\N	\N
8	1	RC-00000008	3	2026-04-03 21:09:46.775801	0.10	{"id": 8, "pagos": [{"id": 1775261382544, "monto": 0.1, "metodo": "Efectivo", "caja_id": 1, "referencia": "", "caja_nombre": "Caja Principal"}], "total": 0.1, "cliente": {"id": 3, "name": "Cliente"}, "anticipo": 0, "facturas": [{"cc_id": 84, "sale_id": 112, "docnumber": "FAC-001-00000037", "monto_aplicado": 0.000000000007275957614183426, "saldo_pendiente_restante": 0}], "receipt_number": "RC-00000008"}	activo	\N	\N	\N
9	1	RC-00000009	3	2026-04-03 21:11:55.126035	120000.00	{"id": 9, "pagos": [{"id": 1775261500320, "monto": 120000, "metodo": "Transferencia", "caja_id": 1, "referencia": "TR-555555555", "caja_nombre": "Caja Principal"}], "total": 120000, "cliente": {"id": 3, "name": "Cliente"}, "anticipo": 0, "facturas": [{"cc_id": 88, "sale_id": 113, "docnumber": "FAC-001-00000038", "monto_aplicado": 120000, "saldo_pendiente_restante": 26530.899999999994}], "receipt_number": "RC-00000009"}	activo	\N	\N	\N
10	1	RC-00000010	3	2026-04-03 21:13:08.360209	26530.90	{"id": 10, "pagos": [{"id": 1775261577680, "monto": 26530.9, "metodo": "Efectivo", "caja_id": 1, "referencia": "", "caja_nombre": "Caja Principal"}], "total": 26530.9, "cliente": {"id": 3, "name": "Cliente"}, "anticipo": 0, "facturas": [{"cc_id": 88, "sale_id": 113, "docnumber": "FAC-001-00000038", "monto_aplicado": 26530.9, "saldo_pendiente_restante": 0}], "receipt_number": "RC-00000010"}	anulado	2026-04-03 22:23:17.451928	1	err
11	1	RC-00000011	3	2026-04-03 21:20:55.598811	130000.00	{"id": 11, "pagos": [{"id": 1775262050304, "monto": 130000, "metodo": "Transferencia", "caja_id": 1, "referencia": "TR-4512120002", "caja_nombre": "Caja Principal"}], "total": 130000, "cliente": {"id": 3, "name": "Cliente"}, "anticipo": 0, "facturas": [{"cc_id": 91, "sale_id": 114, "docnumber": "FAC-001-00000039", "monto_aplicado": 130000, "saldo_pendiente_restante": 16531}], "receipt_number": "RC-00000011"}	anulado	2026-04-03 22:06:30.290596	1	err fc 00039
13	1	RC-00000013	3	2026-04-03 21:43:23.163215	10000.00	{"id": 13, "pagos": [{"id": 1775263401079, "monto": 10000, "metodo": "Efectivo", "caja_id": 1, "referencia": "", "caja_nombre": "Caja Principal"}], "total": 10000, "cliente": {"id": 3, "name": "Cliente"}, "anticipo": 0, "facturas": [], "receipt_number": "RC-00000013"}	anulado	2026-04-03 22:03:56.830529	1	error
12	1	RC-00000012	3	2026-04-03 21:21:22.906829	165361.00	{"id": 12, "pagos": [{"id": 1775262080672, "monto": 165361, "metodo": "Efectivo", "caja_id": 1, "referencia": "", "caja_nombre": "Caja Principal"}], "total": 165361, "cliente": {"id": 3, "name": "Cliente"}, "anticipo": 0, "facturas": [{"cc_id": 91, "sale_id": 114, "docnumber": "FAC-001-00000039", "monto_aplicado": 16531, "saldo_pendiente_restante": 0}], "receipt_number": "RC-00000012"}	anulado	2026-04-03 22:04:15.862667	1	error
14	1	RC-00000014	3	2026-04-03 22:23:56.033912	10000.00	{"id": 14, "pagos": [{"id": 1775265831990, "monto": 10000, "metodo": "Efectivo", "caja_id": 1, "referencia": "", "caja_nombre": "Caja Principal"}], "total": 10000, "cliente": {"id": 3, "name": "Cliente"}, "anticipo": 0, "facturas": [{"cc_id": 91, "sale_id": 114, "docnumber": "FAC-001-00000039", "monto_aplicado": 10000, "saldo_pendiente_restante": 4231.9}], "receipt_number": "RC-00000014"}	activo	\N	\N	\N
15	1	RC-00000015	3	2026-04-03 22:24:27.460257	4231.90	{"id": 15, "pagos": [{"id": 1775265862255, "monto": 4231.9, "metodo": "Efectivo", "caja_id": 1, "referencia": "", "caja_nombre": "Caja Principal"}], "total": 4231.9, "cliente": {"id": 3, "name": "Cliente"}, "anticipo": 0, "facturas": [{"cc_id": 91, "sale_id": 114, "docnumber": "FAC-001-00000039", "monto_aplicado": 4231.9, "saldo_pendiente_restante": 0}], "receipt_number": "RC-00000015"}	activo	\N	\N	\N
16	1	RC-00000016	3	2026-04-04 01:32:34.092371	6000000.00	{"id": 16, "pagos": [{"id": 1775277142721, "monto": 6000000, "metodo": "Efectivo", "caja_id": 1, "referencia": "", "caja_nombre": "Caja Principal"}], "total": 6000000, "cliente": {"id": 3, "name": "Cliente"}, "anticipo": 0, "facturas": [{"cc_id": 146, "sale_id": 115, "docnumber": "FAC-001-00000040", "monto_aplicado": 5861240, "saldo_pendiente_restante": 0}, {"cc_id": 147, "sale_id": 116, "docnumber": "FAC-001-00000041", "monto_aplicado": 138760, "saldo_pendiente_restante": 1131740}], "receipt_number": "RC-00000016"}	activo	\N	\N	\N
17	1	RC-00000017	3	2026-04-04 01:35:38.504053	1131740.00	{"id": 17, "pagos": [{"id": 1775277335273, "monto": 1131740, "metodo": "Efectivo", "caja_id": 1, "referencia": "", "caja_nombre": "Caja Principal"}], "total": 1131740, "cliente": {"id": 3, "name": "Cliente"}, "anticipo": 0, "facturas": [{"cc_id": 147, "sale_id": 116, "docnumber": "FAC-001-00000041", "monto_aplicado": 1131740, "saldo_pendiente_restante": 0}], "receipt_number": "RC-00000017"}	activo	\N	\N	\N
18	1	RC-00000018	3	2026-04-04 02:17:40.914307	500000.00	{"id": 18, "pagos": [{"id": 1775279859549, "monto": 500000, "metodo": "Efectivo", "caja_id": 6, "referencia": "", "caja_nombre": "Caja Test"}], "total": 500000, "cliente": {"id": 3, "name": "Cliente"}, "anticipo": 0, "facturas": [{"cc_id": 151, "sale_id": 117, "docnumber": "FAC-001-00000042", "monto_aplicado": 127050, "saldo_pendiente_restante": 0}, {"cc_id": 152, "sale_id": 118, "docnumber": "FAC-001-00000043", "monto_aplicado": 101640, "saldo_pendiente_restante": 0}, {"cc_id": 153, "sale_id": 119, "docnumber": "FAC-001-00000044", "monto_aplicado": 169400, "saldo_pendiente_restante": 0}, {"cc_id": 155, "sale_id": 120, "docnumber": "FAC-001-00000045", "monto_aplicado": 14653.1, "saldo_pendiente_restante": 0}, {"cc_id": 156, "sale_id": 122, "docnumber": "FAC-001-00000046", "monto_aplicado": 67760, "saldo_pendiente_restante": 0}], "receipt_number": "RC-00000018"}	activo	\N	\N	\N
19	1	RC-00000019	3	2026-04-04 11:22:31.332891	50000.00	{"id": 19, "pagos": [{"id": 1775312527371, "monto": 50000, "metodo": "Efectivo", "caja_id": 1, "referencia": "", "caja_nombre": "Caja Principal"}], "total": 50000, "cliente": {"id": 3, "name": "Cliente"}, "anticipo": 0, "facturas": [{"cc_id": 163, "sale_id": 124, "docnumber": "FAC-001-00000047", "monto_aplicado": 48263.1, "saldo_pendiente_restante": 0}], "receipt_number": "RC-00000019"}	activo	\N	\N	\N
20	1	RC-00000020	3	2026-04-04 12:14:01.384322	10000.00	{"id": 20, "pagos": [{"id": 1775315635279, "monto": 10000, "metodo": "Efectivo", "caja_id": 1, "referencia": "", "caja_nombre": "Caja Principal"}], "total": 10000, "cliente": {"id": 3, "name": "Cliente"}, "anticipo": 0, "facturas": [{"cc_id": 164, "sale_id": 125, "docnumber": "FAC-001-00000048", "monto_aplicado": 10000, "saldo_pendiente_restante": 2916.2000000000007}], "receipt_number": "RC-00000020"}	activo	\N	\N	\N
\.


--
-- Data for Name: recipe_items; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.recipe_items (id, recipeid, inputid, quantity, child_recipeid) FROM stdin;
85	17	2	2.0000	\N
86	17	1	2.0000	\N
87	13	\N	1.0000	11
88	13	\N	1.0000	12
93	16	1	1.0000	\N
94	16	2	1.0000	\N
95	11	1	2.0000	\N
96	11	2	10.0000	\N
75	18	\N	1.0000	17
76	18	\N	1.0000	16
77	12	2	3.0000	\N
78	12	1	2.0000	\N
\.


--
-- Data for Name: recipe_labor; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.recipe_labor (id, recipe_id, labor_id, quantity, empresa_id, sequence_order, notes, createdat) FROM stdin;
2	18	5	3	1	0	\N	2026-03-15 16:14:44.524529
3	12	3	1	1	0	\N	2026-03-15 16:14:57.730731
8	17	2	1	1	0	\N	2026-03-15 16:15:36.370283
9	13	3	1	1	0	\N	2026-03-15 16:15:42.459429
12	16	5	1	1	0	\N	2026-03-25 18:22:49.55538
13	11	2	3	1	0	\N	2026-03-25 19:52:11.749832
14	11	5	1	1	1	\N	2026-03-25 19:52:11.749832
\.


--
-- Data for Name: recipes; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.recipes (id, empresa_id, name, variantid, qty_produced, notes, active, createdat, input_id, recipe_type, labor_cost) FROM stdin;
18	1	REMERALOGO-PT001	257	1.000	\N	t	2026-03-14 21:54:18.284624	\N	PT	0.0000
12	1	FRE-SE01	\N	1.000	\N	t	2026-03-14 20:51:05.404643	3	SE	0.0000
17	1	FRENTE-LOGO-SE	\N	1.000	\N	t	2026-03-14 21:53:10.568195	5	SE	0.0000
13	1	REMERA-PT-L	41	1.000	\N	t	2026-03-14 20:52:13.537827	\N	PT	0.0000
16	1	DORSO-LOGO-SE	\N	1.000	\N	t	2026-03-14 21:52:51.927661	6	SE	0.0000
11	1	DOR-SE01	\N	1.000	\N	t	2026-03-14 20:50:34.894014	4	SE	0.0000
\.


--
-- Data for Name: roles; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.roles (id, empresa_id, name, permissions, issystem, createdat) FROM stdin;
3	1	POS	{"pos": true}	f	2026-03-01 18:41:06.501563
2	1	Vendedor	{"pos": true, "customers": true, "inventory": true, "reports_own": true, "customers_view": true}	t	2026-03-01 18:12:35.868212
1	1	Administrador	{"all": true, "pos": true, "afip": true, "sales": true, "stock": true, "users": true, "config": true, "reports": true, "sectors": true, "approvals": true, "customers": true, "inventory": true, "p0_quotes": true, "p1_orders": true, "providers": true, "production": true, "p2_receipts": true, "p3_invoices": true, "reports_own": true, "iva_settlement": true, "stock_movements": true}	t	2026-03-01 18:12:35.861955
4	1	COMPRAS	{"approvals": true, "p0_quotes": true, "p1_orders": true, "p2_receipts": true, "p3_invoices": true}	f	2026-03-29 09:29:35.457942
5	1	Produccion	{"stock": true, "inventory": true, "production": true, "stock_movements": true}	f	2026-03-29 09:36:35.845391
\.


--
-- Data for Name: saas_settings; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.saas_settings (clave, valor, updated_at) FROM stdin;
\.


--
-- Data for Name: sale_order_items; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.sale_order_items (id, empresa_id, order_id, variant_id, quantity, unit_price, subtotal) FROM stdin;
\.


--
-- Data for Name: sale_orders; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.sale_orders (id, empresa_id, customer_id, salesperson_id, status, total, notes, created_by, created_at, updated_at, confirmed_at, completed_at) FROM stdin;
\.


--
-- Data for Name: saleitems; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.saleitems (id, empresa_id, saleid, variantid, quantity, unitprice, linetotal, description) FROM stdin;
3	1	3	26	2.00	70.00	140.00	\N
4	1	4	26	3.00	70.00	210.00	\N
5	1	5	3	2.00	990.00	1980.00	\N
6	1	6	26	4.00	70.00	280.00	\N
7	1	7	32	2.00	80.00	160.00	\N
8	1	8	32	4.00	80.00	320.00	\N
9	1	9	32	3.00	80.00	240.00	\N
10	1	10	34	2.00	40.00	80.00	\N
11	1	11	110	10.00	50.00	500.00	\N
12	1	12	95	12.00	990.00	11880.00	\N
13	1	13	112	3.00	370.00	1110.00	\N
14	1	17	37	1.00	50.00	50.00	\N
15	1	17	95	1.00	990.00	990.00	\N
16	1	18	110	2.00	50.00	100.00	\N
17	1	18	96	4.00	550.00	2200.00	\N
18	1	18	94	6.00	150.00	900.00	\N
19	1	21	110	3.00	50.00	150.00	\N
20	1	22	95	1.00	990.00	990.00	\N
21	1	23	117	1.00	40.00	40.00	\N
22	1	24	94	1.00	150.00	150.00	\N
23	1	24	111	1.00	550.00	550.00	\N
24	1	25	94	1.00	150.00	150.00	\N
25	1	25	110	1.00	50.00	50.00	\N
26	1	26	94	4.00	150.00	600.00	\N
27	1	26	112	1.00	370.00	370.00	\N
28	1	27	96	2.00	550.00	1100.00	\N
29	1	27	110	2.00	50.00	100.00	\N
30	1	27	94	5.00	150.00	750.00	\N
31	1	28	112	1.00	370.00	370.00	\N
32	1	29	94	1.00	150.00	150.00	\N
33	1	30	115	10.00	0.00	0.00	\N
34	1	30	110	8.00	50.00	400.00	\N
35	1	30	95	7.00	990.00	6930.00	\N
36	1	31	95	1.00	990.00	990.00	\N
37	1	32	111	1.00	550.00	550.00	\N
38	1	33	112	1.00	370.00	370.00	\N
41	1	36	95	1.00	990.00	990.00	\N
42	1	37	96	1.00	550.00	550.00	\N
43	1	38	94	1.00	150.00	150.00	\N
44	1	39	111	1.00	550.00	550.00	\N
47	1	42	95	1.00	990.00	990.00	\N
48	1	43	95	1.00	990.00	990.00	\N
49	1	44	278	7.00	100.00	700.00	\N
50	1	44	279	4.00	110.00	440.00	\N
51	1	44	280	9.00	120.00	1080.00	\N
52	1	45	280	7.00	120.00	840.00	\N
53	1	46	278	10.00	100.00	1000.00	\N
54	1	47	279	2.00	110.00	266.20	\N
55	1	48	278	1.00	100.00	121.00	\N
56	1	49	280	1.00	120.00	145.20	\N
57	1	50	278	2.00	100.00	242.00	\N
58	1	51	279	4.00	650.00	3146.00	\N
59	1	51	117	1.00	40.00	48.40	\N
60	1	52	41	1.00	16220.64	17923.81	\N
61	1	53	280	1.00	12110.00	14653.10	\N
64	1	56	280	1.00	12110.00	14653.10	\N
65	1	57	117	1.00	40.00	48.40	\N
66	1	57	279	4.00	650.00	3146.00	\N
67	1	58	279	2.00	110.00	266.20	\N
68	1	59	280	1.00	12110.00	14653.10	\N
91	1	73	280	1.00	12110.00	14653.10	\N
92	1	74	280	1.00	12110.00	14653.10	\N
93	1	75	\N	1.00	39606.43	39606.43	(FB094) D XN Black Coffee
94	1	75	\N	2.00	48568.46	97136.92	(FB250) D XN Lion's Mane Oocha
95	1	75	\N	1.00	47122.97	47122.97	(FB273) D XN Cocoshii
96	1	75	\N	2.00	40618.27	81236.54	(FB274) D XN Shiitak e Coffee 3in1
97	1	75	\N	1.00	47990.27	47990.27	(FB284) D XN White Coffee Shino
98	1	75	\N	2.00	35703.60	71407.20	(FB382) D XN Lion's Mane Lemon T ea
99	1	75	\N	1.00	23272.39	23272.39	(HF266) D XN T urmeric P owder 50g
100	1	75	\N	1.00	26163.37	26163.37	(HF269) D XN Hibiscus P owder 50g
101	1	75	\N	2.00	13009.41	26018.82	(HF273) D XN P ollen T ablet 30's
102	1	75	\N	1.00	31078.04	31078.04	(PC004) D XN Ganozhi Shampoo
103	1	76	\N	1.00	31078.04	31078.04	(PC004) D XN Ganozhi Shampoo
104	1	76	\N	2.00	13009.41	26018.82	(HF273) D XN P ollen T ablet 30's
105	1	76	\N	1.00	26163.37	26163.37	(HF269) D XN Hibiscus P owder 50g
106	1	76	\N	1.00	23272.39	23272.39	(HF266) D XN T urmeric P owder 50g
107	1	76	\N	2.00	35703.60	71407.20	(FB382) D XN Lion's Mane Lemon T ea
108	1	76	\N	1.00	47990.27	47990.27	(FB284) D XN White Coffee Shino
109	1	76	\N	2.00	40618.27	81236.54	(FB274) D XN Shiitak e Coffee 3in1
110	1	76	\N	1.00	47122.97	47122.97	(FB273) D XN Cocoshii
111	1	76	\N	2.00	48568.46	97136.92	(FB250) D XN Lion's Mane Oocha
112	1	76	\N	1.00	39606.43	39606.43	(FB094) D XN Black Coffee
113	1	77	\N	1.00	39606.43	39606.43	(FB094) D XN Black Coffee
114	1	77	\N	2.00	48568.46	97136.92	(FB250) D XN Lion's Mane Oocha
115	1	77	\N	1.00	47122.97	47122.97	(FB273) D XN Cocoshii
116	1	77	\N	2.00	40618.27	81236.54	(FB274) D XN Shiitak e Coffee 3in1
117	1	77	\N	1.00	47990.27	47990.27	(FB284) D XN White Coffee Shino
118	1	77	\N	2.00	35703.60	71407.20	(FB382) D XN Lion's Mane Lemon T ea
119	1	77	\N	1.00	23272.39	23272.39	(HF266) D XN T urmeric P owder 50g
120	1	77	\N	1.00	26163.37	26163.37	(HF269) D XN Hibiscus P owder 50g
121	1	77	\N	2.00	13009.41	26018.82	(HF273) D XN P ollen T ablet 30's
219	1	130	256	1.00	39.00	39.00	rem2
122	1	77	\N	1.00	31078.04	31078.04	(PC004) D XN Ganozhi Shampoo
123	1	78	\N	1.00	39606.43	39606.43	(FB094) D XN Black Coffee
124	1	78	\N	2.00	48568.46	97136.92	(FB250) D XN Lion's Mane Oocha
125	1	78	\N	1.00	47122.97	47122.97	(FB273) D XN Cocoshii
126	1	78	\N	2.00	40618.27	81236.54	(FB274) D XN Shiitak e Coffee 3in1
127	1	78	\N	1.00	47990.27	47990.27	(FB284) D XN White Coffee Shino
128	1	78	\N	2.00	35703.60	71407.20	(FB382) D XN Lion's Mane Lemon T ea
129	1	78	\N	1.00	23272.39	23272.39	(HF266) D XN T urmeric P owder 50g
130	1	78	\N	1.00	26163.37	26163.37	(HF269) D XN Hibiscus P owder 50g
131	1	78	\N	2.00	13009.41	26018.82	(HF273) D XN P ollen T ablet 30's
132	1	78	\N	1.00	31078.04	31078.04	(PC004) D XN Ganozhi Shampoo
133	1	79	\N	1.00	39606.43	39606.43	(FB094) D XN Black Coffee
134	1	79	\N	2.00	48568.46	97136.92	(FB250) D XN Lion's Mane Oocha
135	1	79	\N	1.00	47122.97	47122.97	(FB273) D XN Cocoshii
136	1	79	\N	2.00	40618.27	81236.54	(FB274) D XN Shiitak e Coffee 3in1
137	1	79	\N	1.00	47990.27	47990.27	(FB284) D XN White Coffee Shino
138	1	79	\N	2.00	35703.60	71407.20	(FB382) D XN Lion's Mane Lemon T ea
139	1	79	\N	1.00	23272.39	23272.39	(HF266) D XN T urmeric P owder 50g
140	1	79	\N	1.00	26163.37	26163.37	(HF269) D XN Hibiscus P owder 50g
141	1	79	\N	2.00	13009.41	26018.82	(HF273) D XN P ollen T ablet 30's
142	1	79	\N	1.00	31078.04	31078.04	(PC004) D XN Ganozhi Shampoo
144	1	81	\N	1.00	991.74	1200.00	flete
145	1	82	\N	1.00	4297.52	5200.00	Recargo Flete
146	1	83	280	2.00	12110.00	29306.20	\N
147	1	84	280	2.00	12110.00	29306.20	\N
148	1	85	280	1.00	12110.00	14653.10	\N
149	1	86	278	2.00	10500.00	25410.00	\N
150	1	87	279	1.00	11480.00	13890.80	\N
151	1	88	279	1.00	11480.00	13890.80	\N
152	1	89	280	1.00	12110.00	14653.10	\N
153	1	90	279	5.00	11480.00	69454.00	\N
154	1	91	\N	1.00	39606.43	39606.43	(FB094) D XN Black Coffee
155	1	91	\N	2.00	48568.46	97136.92	(FB250) D XN Lion's Mane Oocha
156	1	91	\N	1.00	47122.97	47122.97	(FB273) D XN Cocoshii
157	1	91	\N	2.00	40618.27	81236.54	(FB274) D XN Shiitak e Coffee 3in1
158	1	91	\N	1.00	47990.27	47990.27	(FB284) D XN White Coffee Shino
159	1	91	\N	2.00	35703.60	71407.20	(FB382) D XN Lion's Mane Lemon T ea
160	1	91	\N	1.00	23272.39	23272.39	(HF266) D XN T urmeric P owder 50g
161	1	91	\N	1.00	26163.37	26163.37	(HF269) D XN Hibiscus P owder 50g
162	1	91	\N	2.00	13009.41	26018.82	(HF273) D XN P ollen T ablet 30's
163	1	91	\N	1.00	31078.04	31078.04	(PC004) D XN Ganozhi Shampoo
164	1	92	280	3.00	12110.00	43959.30	\N
165	1	93	280	3.00	12110.00	43959.30	\N
166	1	94	280	3.00	12110.00	43959.30	\N
167	1	95	\N	1.00	39606.43	39606.43	(FB094) D XN Black Coffee
168	1	95	\N	2.00	48568.46	97136.92	(FB250) D XN Lion's Mane Oocha
169	1	95	\N	1.00	47122.97	47122.97	(FB273) D XN Cocoshii
170	1	95	\N	2.00	40618.27	81236.54	(FB274) D XN Shiitak e Coffee 3in1
171	1	95	\N	1.00	47990.27	47990.27	(FB284) D XN White Coffee Shino
172	1	95	\N	2.00	35703.60	71407.20	(FB382) D XN Lion's Mane Lemon T ea
173	1	95	\N	1.00	23272.39	23272.39	(HF266) D XN T urmeric P owder 50g
174	1	95	\N	1.00	26163.37	26163.37	(HF269) D XN Hibiscus P owder 50g
175	1	95	\N	2.00	13009.41	26018.82	(HF273) D XN P ollen T ablet 30's
176	1	95	\N	1.00	31078.04	31078.04	(PC004) D XN Ganozhi Shampoo
177	1	96	\N	1.00	39606.43	39606.43	(FB094) D XN Black Coffee
178	1	96	\N	2.00	48568.46	97136.92	(FB250) D XN Lion's Mane Oocha
179	1	96	\N	1.00	47122.97	47122.97	(FB273) D XN Cocoshii
180	1	96	\N	2.00	40618.27	81236.54	(FB274) D XN Shiitak e Coffee 3in1
181	1	96	\N	1.00	47990.27	47990.27	(FB284) D XN White Coffee Shino
182	1	96	\N	2.00	35703.60	71407.20	(FB382) D XN Lion's Mane Lemon T ea
183	1	96	\N	1.00	23272.39	23272.39	(HF266) D XN T urmeric P owder 50g
184	1	96	\N	1.00	26163.37	26163.37	(HF269) D XN Hibiscus P owder 50g
185	1	96	\N	2.00	13009.41	26018.82	(HF273) D XN P ollen T ablet 30's
186	1	96	\N	1.00	31078.04	31078.04	(PC004) D XN Ganozhi Shampoo
187	1	101	\N	1.00	46683.25	46683.25	(FB281) D XN Shiitak e Mocha
188	1	101	\N	1.00	22706.96	22706.96	(HF266) D XN T urmeric P owder 50g
189	1	102	\N	3.00	40618.66	121855.98	(FB215) D XN Lion's Mane Coffee
190	1	102	\N	1.00	45978.06	45978.06	(FB273) D XN Cocoshii
193	1	104	41	19.00	16220.64	340552.34	\N
194	1	105	279	5.00	11480.00	69454.00	\N
195	1	106	279	1.00	11480.00	13890.80	\N
196	1	107	279	3.00	11480.00	41672.40	\N
197	1	108	279	1.00	11480.00	13890.80	\N
198	1	109	278	2.00	10500.00	25410.00	\N
199	1	110	280	2.00	12110.00	29306.20	\N
200	1	111	279	2.00	11480.00	27781.60	\N
201	1	112	280	3.00	12110.00	43959.30	\N
202	1	113	280	10.00	12110.00	146531.00	\N
203	1	114	280	10.00	12110.00	146531.00	\N
204	1	115	280	400.00	12110.00	5861240.00	\N
205	1	116	278	100.00	10500.00	1270500.00	\N
206	1	117	278	10.00	10500.00	127050.00	\N
207	1	118	278	8.00	10500.00	101640.00	\N
208	1	119	278	10.00	14000.00	169400.00	\N
209	1	120	280	1.00	12110.00	14653.10	\N
211	1	122	278	4.00	14000.00	67760.00	\N
212	1	123	280	1.00	12110.00	14653.10	Buzo BRNX
213	1	124	278	4.00	14000.00	67760.00	\N
214	1	125	280	1.00	12110.00	14653.10	\N
215	1	126	278	2.00	14000.00	33880.00	\N
216	1	127	279	1.00	16800.00	20328.00	\N
217	1	128	279	1.00	16800.00	20328.00	\N
218	1	129	278	1.00	14000.00	14000.00	Buzo BRNX
220	1	131	279	2.00	16800.00	33600.00	Buzo BRNX
221	1	132	280	10.00	12110.00	121100.00	Buzo BRNX
222	1	133	279	3.00	16800.00	50400.00	Buzo BRNX
223	1	134	279	3.00	16800.00	50400.00	Buzo BRNX
224	1	135	279	1.00	16800.00	16800.00	Buzo BRNX
225	1	136	256	1.00	39.00	39.00	rem2
\.


--
-- Data for Name: sales; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.sales (id, empresa_id, doctype, docnumber, date, customerid, salespersonid, dailycashid, subtotal, discount, total, status, afip_cae, afip_cae_vto, afip_ptovta, created_at, afip_tipocpbt, iva, parent_sale_id, external_receipt, customer_name_manual, manual_customer_name, notes, origin) FROM stdin;
1	1	Receipt	REC-001-00000001	2026-03-01 15:09:22.794144	\N	1	1	435.60	0.00	435.60	Completed	\N	\N	\N	2026-03-01 15:09:22.794144	\N	0.00	\N	\N	\N	\N	\N	ERP
2	1	Receipt	REC-001-00000002	2026-03-01 15:12:45.559724	\N	1	1	435.60	0.00	435.60	Completed	\N	\N	\N	2026-03-01 15:12:45.559724	\N	0.00	\N	\N	\N	\N	\N	ERP
3	1	Receipt	REC-001-00000003	2026-03-01 15:26:45.054452	\N	1	1	169.40	0.00	169.40	Completed	\N	\N	\N	2026-03-01 15:26:45.054452	\N	0.00	\N	\N	\N	\N	\N	ERP
5	1	Receipt	REC-001-00000004	2026-03-01 15:30:38.864931	\N	1	1	2395.80	0.00	2395.80	Completed	\N	\N	\N	2026-03-01 15:30:38.864931	\N	0.00	\N	\N	\N	\N	\N	ERP
6	1	Electronic	FAC-001-00000003	2026-03-01 15:36:05.369901	1	1	1	338.80	0.00	338.80	Completed	86090012955914	2026-03-11	1	2026-03-01 15:36:05.369901	\N	0.00	\N	\N	\N	\N	\N	ERP
4	1	Electronic	FAC-001-00000003	2026-03-01 15:27:15.502906	1	1	1	254.10	0.00	254.10	Completed	\N	\N	1	2026-03-01 15:27:15.502906	\N	0.00	\N	\N	\N	\N	\N	ERP
7	1	Electronic	FAC-001-00000001	2026-03-01 17:26:11.737968	2	1	1	193.60	0.00	193.60	Completed	86090012974037	2026-03-11	1	2026-03-01 17:26:11.737968	\N	0.00	\N	\N	\N	\N	\N	ERP
8	1	Electronic	FAC-001-00000002	2026-03-01 17:26:56.115492	1	1	1	387.20	0.00	387.20	Completed	86090012974053	2026-03-11	1	2026-03-01 17:26:56.115492	\N	0.00	\N	\N	\N	\N	\N	ERP
9	1	Electronic	FAC-001-00000003	2026-03-01 17:27:34.554125	2	1	1	290.40	0.00	290.40	Completed	86090012974066	2026-03-11	1	2026-03-01 17:27:34.554125	\N	0.00	\N	\N	\N	\N	\N	ERP
13	1	Electronic	FAC-001-00000005	2026-03-02 12:28:36.026086	\N	1	1	1343.10	0.00	1343.10	Completed	86090013108242	2026-03-12	1	2026-03-02 12:28:36.026086	\N	0.00	\N	\N	\N	\N	\N	ERP
10	1	Receipt	REC-001-00000005	2026-02-28 12:10:05.540801	\N	1	1	96.80	0.00	96.80	Completed	\N	\N	\N	2026-02-28 12:10:05.540801	\N	0.00	\N	\N	\N	\N	\N	ERP
12	1	Receipt	REC-001-00000006	2026-03-01 12:27:20.558688	1	1	1	14374.80	0.00	14374.80	Completed	\N	\N	\N	2026-03-01 12:27:20.558688	\N	0.00	\N	\N	\N	\N	\N	ERP
11	1	Electronic	FAC-001-00000004	2026-02-22 12:17:29.2835	\N	1	1	605.00	0.00	605.00	Completed	86090013102482	2026-03-12	1	2026-02-22 12:17:29.2835	\N	0.00	\N	\N	\N	\N	\N	ERP
17	1	Electronic	FAC-001-00000005	2026-03-02 13:44:55.426171	3	1	1	1258.40	0.00	1258.40	Completed	86090013165394	2026-03-12	1	2026-03-02 13:44:55.426171	\N	0.00	\N	\N	\N	\N	\N	ERP
18	1	Electronic	FAC-001-00000008	2026-03-02 13:51:41.82894	4	1	1	3872.00	0.00	3872.00	Completed	86090013165807	2026-03-12	1	2026-03-02 13:51:41.82894	\N	0.00	\N	\N	\N	\N	\N	ERP
21	1	Electronic	FAC-001-00000010	2026-03-02 14:28:30.178376	4	\N	1	181.50	0.00	181.50	Completed	86090013168473	2026-03-12	1	2026-03-02 14:28:30.178376	\N	0.00	\N	\N	\N	\N	\N	ERP
22	1	Electronic	FAC-001-00000011	2026-03-02 15:08:49.247487	4	4	1	1197.90	0.00	1197.90	Completed	86090013221544	2026-03-12	1	2026-03-02 15:08:49.247487	\N	0.00	\N	\N	\N	\N	\N	ERP
23	1	Receipt	REC-001-00000007	2026-03-02 15:09:36.996026	\N	4	1	48.40	0.00	48.40	Completed	\N	\N	\N	2026-03-02 15:09:36.996026	\N	0.00	\N	\N	\N	\N	\N	ERP
24	1	Electronic	FAC-001-00000012	2026-03-03 20:55:34.562096	4	\N	1	847.00	0.00	847.00	Completed	86090013690652	2026-03-13	1	2026-03-03 20:55:34.562096	\N	0.00	\N	\N	\N	\N	\N	ERP
25	1	Electronic	FAC-001-00000013	2026-03-03 20:58:48.460398	4	\N	1	242.00	0.00	242.00	Completed	86090013690754	2026-03-13	1	2026-03-03 20:58:48.460398	\N	0.00	\N	\N	\N	\N	\N	ERP
26	1	Electronic	FAC-001-00000014	2026-03-03 21:00:02.442352	4	\N	1	1173.70	0.00	1173.70	Completed	86090013690814	2026-03-14	1	2026-03-03 21:00:02.442352	\N	0.00	\N	\N	\N	\N	\N	ERP
27	1	Electronic	FAC-001-00000015	2026-03-03 21:58:02.002543	4	\N	1	1950.00	0.00	2359.50	Completed	86090013692214	2026-03-14	1	2026-03-03 21:58:02.002543	6	409.50	\N	\N	\N	\N	\N	ERP
28	1	Electronic	FAC-001-00000016	2026-03-03 22:29:08.669718	4	\N	1	370.00	0.00	447.70	Completed	86090013692714	2026-03-14	1	2026-03-03 22:29:08.669718	6	77.70	\N	\N	\N	\N	\N	ERP
29	1	Receipt	REC-001-00000008	2026-03-03 22:31:57.001441	\N	\N	1	150.00	0.00	181.50	Completed	\N	\N	\N	2026-03-03 22:31:57.001441	\N	31.50	\N	\N	\N	\N	\N	ERP
30	1	Electronic	FAC-001-00000017	2026-03-04 22:57:45.023157	4	\N	1	7330.00	0.00	8869.30	Completed	86090013836078	2026-03-15	1	2026-03-04 22:57:45.023157	6	1539.30	\N	\N	\N	\N	\N	ERP
31	1	Electronic	FAC-001-00000018	2026-03-06 23:03:55.234613	6	\N	1	990.00	0.00	1197.90	Completed	86100016821612	2026-03-17	1	2026-03-06 23:03:55.234613	6	207.90	\N	\N	\N	\N	\N	ERP
32	1	Electronic	FAC-001-00000007	2026-03-06 23:05:24.787277	3	\N	1	550.00	0.00	665.50	Completed	86100016821772	2026-03-17	1	2026-03-06 23:05:24.787277	1	115.50	\N	\N	\N	\N	\N	ERP
33	1	Electronic	FAC-001-00000008	2026-03-07 10:36:51.954719	3	\N	1	370.00	0.00	447.70	Completed	86100016836160	2026-03-17	1	2026-03-07 10:36:51.954719	1	77.70	\N	\N	\N	\N	\N	ERP
36	1	Electronic	FAC-001-00000009	2026-03-07 11:40:40.713189	3	\N	1	990.00	0.00	1197.90	Completed	86100016840604	2026-03-17	1	2026-03-07 11:40:40.713189	1	207.90	\N	\N	\N	\N	\N	ERP
37	1	Electronic	FAC-001-00000019	2026-03-07 11:55:18.802044	2	\N	1	550.00	0.00	665.50	Completed	86100016841003	2026-03-17	1	2026-03-07 11:55:18.802044	6	115.50	\N	\N	\N	\N	\N	ERP
38	1	Electronic	FAC-001-00000010	2026-03-07 12:10:55.753521	3	\N	1	150.00	0.00	181.50	Completed	86100016842677	2026-03-17	1	2026-03-07 12:10:55.753521	1	31.50	\N	\N	\N	\N	\N	ERP
39	1	Electronic	FAC-001-00000020	2026-03-07 12:16:56.96906	6	\N	1	550.00	0.00	665.50	Completed	86100016843770	2026-03-17	1	2026-03-07 12:16:56.96906	6	115.50	\N	\N	\N	\N	\N	ERP
42	1	Electronic	FAC-001-00000011	2026-03-07 12:29:28.253283	3	\N	1	818.18	0.00	990.00	Completed	86100016844640	2026-03-17	1	2026-03-07 12:29:28.253283	1	171.82	\N	\N	\N	\N	\N	ERP
43	1	Electronic	FAC-001-00000021	2026-03-07 12:30:14.805002	6	\N	1	818.18	0.00	990.00	Completed	86100016844666	2026-03-17	1	2026-03-07 12:30:14.805002	6	171.82	\N	\N	\N	\N	\N	ERP
44	1	Electronic	FAC-001-00000012	2026-03-07 14:27:22.587073	3	\N	1	1834.71	0.00	2220.00	Completed	86100016848717	2026-03-17	1	2026-03-07 14:27:22.587073	1	385.29	\N	\N	\N	\N	\N	ERP
45	1	Electronic	FAC-001-00000013	2026-03-08 00:53:06.021439	3	\N	1	694.21	0.00	840.00	Completed	86100016869950	2026-03-18	1	2026-03-08 00:53:06.021439	1	145.79	\N	\N	\N	\N	\N	ERP
46	1	Electronic	FAC-001-00000014	2026-03-08 00:58:46.678409	3	\N	1	826.45	0.00	1000.00	Completed	86100016869963	2026-03-18	1	2026-03-08 00:58:46.678409	1	173.55	\N	\N	\N	\N	\N	ERP
47	1	Electronic	FAC-001-00000022	2026-03-08 10:31:40.316329	4	\N	1	220.00	0.00	266.20	Completed	86100016881550	2026-03-18	1	2026-03-08 10:31:40.316329	6	46.20	\N	\N	\N	\N	\N	ERP
48	1	Electronic	FAC-001-00000015	2026-03-08 10:33:14.751091	3	\N	1	100.00	0.00	121.00	Completed	86100016881563	2026-03-18	1	2026-03-08 10:33:14.751091	1	21.00	\N	\N	\N	\N	\N	ERP
49	1	Electronic	FAC-001-00000023	2026-03-08 10:37:29.864953	4	\N	1	120.00	0.00	145.20	Completed	86100016882051	2026-03-18	1	2026-03-08 10:37:29.864953	6	25.20	\N	\N	\N	\N	\N	ERP
50	1	Electronic	FAC-001-00000016	2026-03-08 10:38:17.125269	3	\N	1	200.00	0.00	242.00	Completed	86100016882080	2026-03-18	1	2026-03-08 10:38:17.125269	1	42.00	\N	\N	\N	\N	\N	ERP
51	1	Electronic	FAC-001-00000017	2026-03-10 13:41:44.900001	3	\N	1	2640.00	0.00	3194.40	Completed	86100017234748	2026-03-20	1	2026-03-10 13:41:44.900001	1	554.40	\N	\N	\N	\N	\N	ERP
52	1	Electronic	FAC-001-00000018	2026-03-21 09:59:25.843363	3	\N	1	16220.64	0.00	17923.81	Completed	86120020740940	2026-03-31	1	2026-03-21 09:59:25.843363	1	1703.17	\N	\N	\N	\N	\N	ERP
53	1	Electronic	FAC-001-00000019	2026-03-22 01:13:26.941774	3	\N	1	12110.00	0.00	14653.10	Completed	86120020871251	2026-04-01	1	2026-03-22 01:13:26.941774	1	2543.10	\N	\N	\N	\N	\N	ERP
56	1	Electronic	NC-0001-00000002	2026-03-22 13:27:52.098112	3	\N	1	12110.00	0.00	14653.10	Completed	86120020891375	2026-04-01	1	2026-03-22 13:27:52.098112	3	0.00	53	\N	\N	\N	\N	ERP
57	1	Electronic	NC-0001-00000003	2026-03-22 13:43:32.668924	3	\N	1	2640.00	0.00	3194.40	Completed	86120020891760	2026-04-01	1	2026-03-22 13:43:32.668924	3	0.00	51	\N	\N	\N	\N	ERP
58	1	Electronic	NC-0001-00000002	2026-03-22 13:44:11.334267	4	\N	1	220.00	0.00	266.20	Completed	86120020891773	2026-04-01	1	2026-03-22 13:44:11.334267	8	0.00	47	\N	\N	\N	\N	ERP
59	1	Electronic	FAC-001-00000020	2026-03-22 16:07:51.490335	3	\N	1	12110.00	0.00	14653.10	Completed	86120020894661	2026-04-01	1	2026-03-22 16:07:51.490335	1	2543.10	\N	\N	\N	\N	\N	ERP
91	1	Electronic	FAC-001-00000029	2026-03-26 13:29:56.885686	\N	\N	1	491032.95	0.00	594150.00	Completed	86130021634401	2026-04-05	1	2026-03-26 13:29:56.885686	6	103116.92	\N	IMP-826621713-NODATE-594158	\N	RA UL NELSON MAMANI	\N	ERP
73	1	Electronic	FAC-001-00000021	2026-03-23 22:55:05.421345	3	\N	1	12110.00	0.00	14653.10	Completed	86120021041757	2026-04-03	1	2026-03-23 22:55:05.421345	1	2543.10	\N	\N	\N	\N	\N	ERP
74	1	Electronic	NC-0001-00000004	2026-03-23 22:55:22.450424	3	\N	1	12110.00	0.00	14653.10	Completed	86120021041760	2026-04-03	1	2026-03-23 22:55:22.450424	3	0.00	73	\N	\N	\N	\N	ERP
75	1	Electronic	FAC-001-00000025	2026-03-23 22:58:10.300153	\N	\N	1	491032.95	0.00	594150.00	Completed	86120021041875	2026-04-03	1	2026-03-23 22:58:10.300153	6	103116.92	\N	IMP-826621713-NODATE-594150	\N	RA UL NELSON MAMANI	\N	ERP
76	1	Electronic	NC-0001-00000003	2026-03-23 23:02:36.854786	\N	\N	1	491032.95	0.00	594150.00	Completed	86120021042156	2026-04-03	1	2026-03-23 23:02:36.854786	8	0.00	75	\N	\N	\N	\N	ERP
77	1	Electronic	FAC-001-00000026	2026-03-23 23:17:07.446047	\N	\N	1	491032.95	0.00	594150.00	Completed	86120021042965	2026-04-03	1	2026-03-23 23:17:07.446047	6	103116.92	\N	IMP-826621713-NODATE-59415	\N	RA UL NELSON MAMANI	\N	ERP
78	1	Electronic	FAC-001-00000027	2026-03-23 23:31:54.793046	\N	\N	1	491032.95	0.00	594150.00	Completed	86120021043500	2026-04-03	1	2026-03-23 23:31:54.793046	6	103116.92	\N	IMP-826621713-NODATE-594157	\N	RA UL NELSON MAMANI	\N	ERP
79	1	Electronic	FAC-001-00000028	2026-03-23 23:38:30.168734	\N	\N	1	491032.95	0.00	594150.00	Completed	86120021043660	2026-04-03	1	2026-03-23 23:38:30.168734	6	103116.92	\N	IMP-826621713-NODATE-594155	\N	RA UL NELSON MAMANI	\N	ERP
81	1	Electronic	ND-0001-00000002	2026-03-23 23:46:20.682778	\N	\N	1	991.74	0.00	1200.00	Completed	86120021043979	2026-04-03	1	2026-03-23 23:46:20.682778	7	0.00	79	\N	\N	RA UL NELSON MAMANI	\N	ERP
82	1	Electronic	ND-0001-00000003	2026-03-24 00:05:35.823556	\N	\N	1	4297.52	0.00	5200.00	Completed	86120021045939	2026-04-03	1	2026-03-24 00:05:35.823556	7	0.00	78	\N	\N	RA UL NELSON MAMANI	Ajuste en concepto de Recargo Flete sobre la operación documentada en la Factura N° FAC-001-00000027 de fecha 23/3/2026.	ERP
83	1	Electronic	FAC-001-00000022	2026-03-24 22:32:27.332847	3	\N	1	24220.00	0.00	29306.20	Completed	86120021096278	2026-04-04	1	2026-03-24 22:32:27.332847	1	5086.20	\N	\N	\N	\N	\N	ERP
84	1	Electronic	NC-0001-00000005	2026-03-24 22:33:19.739725	3	\N	1	24220.00	0.00	29306.20	Completed	86120021096309	2026-04-04	1	2026-03-24 22:33:19.739725	3	0.00	83	\N	\N	\N	El presente comprobante se emite en concepto de ajuste total sobre la operación documentada en la Factura N° FAC-001-00000022 de fecha 24/3/2026.	ERP
90	1	Electronic	FAC-001-00000027	2026-03-25 23:05:53.389533	3	\N	1	57400.00	0.00	69454.00	Parcial	86120021224656	2026-04-05	1	2026-03-25 23:05:53.389533	1	12054.00	\N	\N	\N	\N	\N	ERP
92	1	Electronic	FAC-001-00000028	2026-03-27 10:04:03.453682	3	\N	1	36330.00	0.00	43959.30	Parcial	86130021893473	2026-04-06	1	2026-03-27 10:04:03.453682	1	7629.30	\N	\N	\N	\N	\N	ERP
88	1	Receipt	REC-001-00000009	2026-03-25 17:16:41.907224	3	\N	1	11480.00	0.00	13890.80	Completed	\N	\N	\N	2026-03-25 17:16:41.907224	\N	2410.80	\N	\N	\N	\N	\N	ERP
89	1	Electronic	FAC-001-00000026	2026-03-25 17:27:39.561244	3	\N	1	12110.00	0.00	14653.10	Completed	86120021204841	2026-04-04	1	2026-03-25 17:27:39.561244	1	2543.10	\N	\N	\N	\N	\N	ERP
109	1	Electronic	FAC-001-00000035	2026-04-03 16:54:06.379762	3	\N	1	21000.00	0.00	25410.00	Completed	86140028351929	2026-04-13	1	2026-04-03 16:54:06.379762	1	4410.00	\N	\N	\N	\N	\N	ERP
93	1	Electronic	FAC-001-00000029	2026-03-27 12:48:38.024335	3	\N	1	36330.00	0.00	43959.30	Completed	86130021930788	2026-04-06	1	2026-03-27 12:48:38.024335	1	7629.30	\N	\N	\N	\N	\N	ERP
94	1	Electronic	NC-0001-00000006	2026-03-27 12:49:59.244821	3	\N	1	36330.00	0.00	43959.30	Completed	86130021930851	2026-04-06	1	2026-03-27 12:49:59.244821	3	0.00	93	\N	\N	\N	El presente comprobante se emite en concepto de ajuste total sobre la operación documentada en la Factura N° FAC-001-00000029 de fecha 27/3/2026.	ERP
95	1	Electronic	FAC-001-00000030	2026-03-27 13:00:57.39675	\N	\N	1	491032.95	0.00	594150.00	Completed	86130021932175	2026-04-06	1	2026-03-27 13:00:57.39675	6	103116.92	\N	IMP-826621713-NODATE-5941598	\N	RA UL NELSON MAMANI	\N	ERP
96	1	Electronic	FAC-001-00000031	2026-03-27 23:03:43.414084	\N	\N	1	491032.95	0.00	594150.00	Completed	86130022250985	2026-04-07	1	2026-03-27 23:03:43.414084	6	103116.92	\N	IMP-826621713-NODATE-5941512	\N	RA UL NELSON MAMANI	\N	ERP
100	1	Receipt	REC-TEST-003	2026-03-28 08:56:56.401003	13	\N	6	100.00	0.00	100.00	Completed	\N	\N	\N	2026-03-28 08:56:56.401003	\N	0.00	\N	\N	\N	\N	\N	ERP
101	1	Electronic	FAC-001-00000032	2026-04-02 22:32:24.37211	\N	\N	6	69390.21	0.00	83960.00	Completed	86140028147169	2026-04-13	1	2026-04-02 22:32:24.37211	6	14571.94	\N	IMP-829688772-NODATE-83960	\N	JU ANA Y ANAGE	\N	ERP
102	1	Electronic	FAC-001-00000033	2026-04-02 22:32:31.046649	\N	\N	6	167834.04	0.00	203080.00	Completed	86140028147172	2026-04-13	1	2026-04-02 22:32:31.046649	6	35245.15	\N	IMP-610177601-NODATE-203080	\N	CHRISTIAN RODRIGO OÑA	\N	ERP
85	1	Electronic	FAC-001-00000023	2026-03-25 17:07:07.219815	3	\N	1	12110.00	0.00	14653.10	Cobrada	86120021200745	2026-04-04	1	2026-03-25 17:07:07.219815	1	2543.10	\N	\N	\N	\N	\N	ERP
86	1	Electronic	FAC-001-00000024	2026-03-25 17:11:09.318285	3	\N	1	21000.00	0.00	25410.00	Cobrada	86120021201380	2026-04-04	1	2026-03-25 17:11:09.318285	1	4410.00	\N	\N	\N	\N	\N	ERP
87	1	Electronic	FAC-001-00000025	2026-03-25 17:16:18.666143	3	\N	1	11480.00	0.00	13890.80	Parcial	86120021202129	2026-04-04	1	2026-03-25 17:16:18.666143	1	2410.80	\N	\N	\N	\N	\N	ERP
104	1	Electronic	FAC-001-00000030	2026-04-03 14:56:12.293388	3	\N	1	308192.16	0.00	340552.34	Completed	86140028186000	2026-04-13	1	2026-04-03 14:56:12.293388	1	32360.18	\N	\N	\N	\N	\N	ERP
105	1	Electronic	FAC-001-00000031	2026-04-03 15:26:29.065133	3	\N	1	57400.00	0.00	69454.00	Completed	86140028236078	2026-04-13	1	2026-04-03 15:26:29.065133	1	12054.00	\N	\N	\N	\N	\N	ERP
106	1	Electronic	FAC-001-00000032	2026-04-03 15:41:40.05608	3	\N	1	11480.00	0.00	13890.80	Completed	86140028250303	2026-04-13	1	2026-04-03 15:41:40.05608	1	2410.80	\N	\N	\N	\N	\N	ERP
107	1	Electronic	FAC-001-00000033	2026-04-03 16:04:42.780623	3	\N	1	34440.00	0.00	41672.40	Completed	86140028278292	2026-04-13	1	2026-04-03 16:04:42.780623	1	7232.40	\N	\N	\N	\N	\N	ERP
108	1	Electronic	FAC-001-00000034	2026-04-03 16:52:23.32268	3	\N	1	11480.00	0.00	13890.80	Completed	86140028349416	2026-04-13	1	2026-04-03 16:52:23.32268	1	2410.80	\N	\N	\N	\N	\N	ERP
110	1	Receipt	REC-001-00000004	2026-04-03 17:08:17.614736	3	\N	1	24220.00	0.00	29306.20	Cobrada	\N	\N	\N	2026-04-03 17:08:17.614736	\N	5086.20	\N	\N	\N	\N	\N	ERP
111	1	Electronic	FAC-001-00000036	2026-04-03 18:58:20.435532	3	\N	1	22960.00	0.00	27781.60	Completed	86140028471011	2026-04-13	1	2026-04-03 18:58:20.435532	1	4821.60	\N	\N	\N	\N	\N	ERP
112	1	Electronic	FAC-001-00000037	2026-04-03 18:59:47.775722	3	\N	1	36330.00	0.00	43959.30	Cobrada	86140028473584	2026-04-13	1	2026-04-03 18:59:47.775722	1	7629.30	\N	\N	\N	\N	\N	ERP
113	1	Electronic	FAC-001-00000038	2026-04-03 21:10:31.398922	3	\N	1	121100.00	0.00	146531.00	Parcial	86140028592395	2026-04-14	1	2026-04-03 21:10:31.398922	1	25431.00	\N	\N	\N	\N	\N	ERP
114	1	Electronic	FAC-001-00000039	2026-04-03 21:20:08.275688	3	\N	1	121100.00	0.00	146531.00	Cobrada	86140028605351	2026-04-14	1	2026-04-03 21:20:08.275688	1	25431.00	\N	\N	\N	\N	\N	ERP
116	1	Electronic	FAC-001-00000041	2026-04-04 01:28:18.987081	3	\N	1	1050000.00	0.00	1270500.00	Cobrada	86140028823375	2026-04-14	1	2026-04-04 01:28:18.987081	1	220500.00	\N	\N	\N	\N	\N	ERP
115	1	Electronic	FAC-001-00000040	2026-04-04 01:24:55.875907	3	\N	1	4844000.00	0.00	5861240.00	Cobrada	86140028820783	2026-04-14	1	2026-04-04 01:24:55.875907	1	1017240.00	\N	\N	\N	\N	\N	ERP
117	1	Electronic	FAC-001-00000042	2026-04-04 01:37:34.040423	3	\N	1	105000.00	0.00	127050.00	Cobrada	86140028831106	2026-04-14	1	2026-04-04 01:37:34.040423	1	22050.00	\N	\N	\N	\N	\N	ERP
123	1	Electronic	NC-0001-00000008	2026-04-04 02:16:05.494362	3	\N	1	12110.00	0.00	14653.10	Completed	86140028866943	2026-04-14	1	2026-04-04 02:16:05.494362	3	0.00	120	\N	\N	\N	El presente comprobante se emite en concepto de ajuste total sobre la operación documentada en la Factura N° FAC-001-00000045 de fecha 4/4/2026.	ERP
118	1	Electronic	FAC-001-00000043	2026-04-04 01:48:47.35084	3	\N	1	84000.00	0.00	101640.00	Cobrada	86140028838807	2026-04-14	1	2026-04-04 01:48:47.35084	1	17640.00	\N	\N	\N	\N	\N	ERP
119	1	Electronic	FAC-001-00000044	2026-04-04 01:55:56.87869	3	\N	1	140000.00	0.00	169400.00	Cobrada	86140028848952	2026-04-14	1	2026-04-04 01:55:56.87869	1	29400.00	\N	\N	\N	\N	\N	ERP
120	1	Electronic	FAC-001-00000045	2026-04-04 02:06:24.792702	3	\N	1	12110.00	0.00	14653.10	Cobrada	86140028856827	2026-04-14	1	2026-04-04 02:06:24.792702	1	2543.10	\N	\N	\N	\N	\N	ERP
122	1	Electronic	FAC-001-00000046	2026-04-04 02:11:55.195302	3	\N	1	56000.00	0.00	67760.00	Cobrada	86140028861804	2026-04-14	1	2026-04-04 02:11:55.195302	1	11760.00	\N	\N	\N	\N	\N	ERP
126	1	Electronic	FAC-001-00000049	2026-04-04 10:23:30.072549	3	\N	1	28000.00	0.00	33880.00	Completed	86140029369316	2026-04-14	1	2026-04-04 10:23:30.072549	1	5880.00	\N	\N	\N	\N	\N	ERP
124	1	Electronic	FAC-001-00000047	2026-04-04 02:21:36.878295	3	\N	1	56000.00	0.00	67760.00	Cobrada	86140028869726	2026-04-14	1	2026-04-04 02:21:36.878295	1	11760.00	\N	\N	\N	\N	\N	ERP
127	1	Electronic	FAC-001-00000050	2026-04-04 11:58:08.147594	3	\N	1	16800.00	0.00	20328.00	Completed	86140029640061	2026-04-14	1	2026-04-04 11:58:08.147594	1	3528.00	\N	\N	\N	\N	\N	ERP
125	1	Electronic	FAC-001-00000048	2026-04-04 02:30:07.533376	3	\N	1	12110.00	0.00	14653.10	Parcial	86140028879928	2026-04-14	1	2026-04-04 02:30:07.533376	1	2543.10	\N	\N	\N	\N	\N	ERP
128	1	Receipt	REC-001-00000005	2026-04-04 16:04:54.794281	3	\N	6	16800.00	0.00	20328.00	Completed	\N	\N	\N	2026-04-04 16:04:54.794281	\N	3528.00	\N	\N	\N	\N	\N	ERP
129	1	Invoice	WEB-1775339918806	2026-04-04 18:58:38.80745	14	\N	1	14000.00	0.00	14000.00	Pending	\N	\N	\N	2026-04-04 18:58:38.80745	\N	0.00	\N	\N	\N	\N	Retiro en Sucursal	ECOMMERCE
130	1	Invoice	WEB-1775340289486	2026-04-04 19:04:49.487167	15	\N	1	39.00	0.00	39.00	Pending	\N	\N	\N	2026-04-04 19:04:49.487167	\N	0.00	\N	\N	\N	\N	Retiro en Sucursal	ECOMMERCE
131	1	Invoice	WEB-1775341501001	2026-04-04 19:25:01.002292	16	\N	1	33600.00	0.00	33600.00	Pending	\N	\N	\N	2026-04-04 19:25:01.002292	\N	0.00	\N	\N	\N	\N	Retiro en Sucursal	ECOMMERCE
132	1	Invoice	WEB-1775354685833	2026-04-04 23:04:45.833685	17	\N	1	121100.00	0.00	121100.00	Pending	\N	\N	\N	2026-04-04 23:04:45.833685	\N	0.00	\N	\N	\N	\N	Retiro en Sucursal	ECOMMERCE
133	1	Invoice	WEB-1775356279573	2026-04-04 23:31:19.574878	18	\N	1	50400.00	0.00	50400.00	Pending	\N	\N	\N	2026-04-04 23:31:19.574878	\N	0.00	\N	\N	\N	\N	Retiro en Sucursal	ECOMMERCE
134	1	Invoice	WEB-1775357864180	2026-04-04 23:57:44.181386	19	\N	1	51900.00	0.00	51900.00	Pending	\N	\N	\N	2026-04-04 23:57:44.181386	\N	0.00	\N	\N	\N	\N	Envío a: corbeta cefiro 1473, pilar	ECOMMERCE
135	1	Invoice	WEB-1775358376933	2026-04-05 00:06:16.933645	19	\N	1	16800.00	0.00	16800.00	Pending	\N	\N	\N	2026-04-05 00:06:16.933645	\N	0.00	\N	\N	\N	\N	Envío a: Retiro en Sucursal: Punto de Venta Principal - Av. San Martin 1442	ECOMMERCE
136	1	Invoice	WEB-1775359866717	2026-04-05 00:31:06.719085	19	\N	1	1539.00	0.00	1539.00	Pending	\N	\N	\N	2026-04-05 00:31:06.719085	\N	0.00	\N	\N	\N	\N	Envío a: corbeta cefiro 1473	ECOMMERCE
\.


--
-- Data for Name: salespersons; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.salespersons (id, empresa_id, name, commissionrate, defaultptovtaid, isactive) FROM stdin;
2	2	Vendedor General	0.00	\N	t
3	3	Vendedor General	0.00	\N	t
1	1	Vendedores San Martin	5.00	1	t
4	1	Vendedores San Justo	2.00	2	t
5	1	Vendedor Peru	0.00	3	t
6	1	macarro	0.00	3	t
\.


--
-- Data for Name: sizegrids; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.sizegrids (id, name, empresa_id) FROM stdin;
1	Adult Standard	1
2	Adult Standard	1
\.


--
-- Data for Name: sizes; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.sizes (id, empresa_id, gridid, code, sortorder) FROM stdin;
1	1	1	S	1
2	1	1	M	2
3	1	1	L	3
4	1	1	XL	4
5	1	2	NS	1
6	1	2	NL	2
7	1	2	NXL	3
8	1	3	35	1
9	1	3	37	2
10	1	3	40	3
11	1	3	44	4
12	1	1	XXL	5
13	1	4	XXXL	1
14	1	5	T1	1
15	1	5	T2	2
16	1	5	T3	3
\.


--
-- Data for Name: stock_by_warehouse; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.stock_by_warehouse (id, empresa_id, warehouse_id, variant_id, input_id, quantity, reserved, updated_at) FROM stdin;
3	1	3	256	\N	1.0000	0.0000	2026-03-29 17:54:54.822437
4	1	3	257	\N	67.0000	0.0000	2026-03-29 17:54:54.822437
7	1	1	\N	5	44.0000	0.0000	2026-03-29 17:54:54.822437
8	1	1	\N	6	44.0000	0.0000	2026-03-29 17:54:54.822437
9	1	1	\N	3	1.0000	1.0000	2026-03-29 17:54:54.822437
10	1	1	\N	1	-366.0000	0.0000	2026-03-29 17:54:54.822437
11	1	1	\N	2	-516.0000	0.0000	2026-03-29 17:54:54.822437
12	1	1	\N	4	1.0000	1.0000	2026-03-29 17:54:54.822437
13	1	2	41	\N	1.0000	0.0000	2026-04-02 23:49:58.495641
2	1	3	41	\N	-1.0000	0.0000	2026-04-03 14:56:12.293388
6	1	3	280	\N	591.0000	0.0000	2026-04-04 02:30:07.533376
14	1	3	280	\N	0.0000	0.0000	2026-04-04 02:30:07.533376
5	1	3	278	\N	470.0000	0.0000	2026-04-04 10:23:30.072549
1	1	3	279	\N	230.0000	0.0000	2026-04-04 16:04:54.794281
\.


--
-- Data for Name: stock_reservations; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.stock_reservations (id, empresa_id, variant_id, input_id, order_type, order_id, quantity, status, created_at) FROM stdin;
162	1	\N	3	production_order	76	1.000	consumed	2026-03-18 19:22:18.159957
163	1	\N	4	production_order	76	1.000	consumed	2026-03-18 19:22:23.512859
106	1	\N	2	production_order	49	3.000	consumed	2026-03-14 21:29:58.603342
107	1	\N	1	production_order	49	2.000	consumed	2026-03-14 21:29:58.603342
104	1	\N	1	production_order	48	2.000	consumed	2026-03-14 21:29:57.351661
105	1	\N	2	production_order	48	10.000	consumed	2026-03-14 21:29:57.351661
110	1	\N	1	production_order	50	2.000	cancelled	2026-03-14 21:31:55.455299
111	1	\N	2	production_order	50	10.000	cancelled	2026-03-14 21:31:55.455299
108	1	\N	4	production_order	47	1.000	cancelled	2026-03-14 21:30:45.147987
109	1	\N	3	production_order	47	1.000	cancelled	2026-03-14 21:30:45.147987
164	1	\N	1	production_order	80	2.000	consumed	2026-03-21 09:15:12.495837
165	1	\N	2	production_order	80	10.000	consumed	2026-03-21 09:15:12.495837
166	1	\N	2	production_order	81	3.000	consumed	2026-03-21 09:15:12.495837
114	1	\N	1	production_order	53	1.000	consumed	2026-03-14 21:55:38.976186
115	1	\N	2	production_order	53	1.000	consumed	2026-03-14 21:55:38.976186
167	1	\N	1	production_order	81	2.000	consumed	2026-03-21 09:15:12.495837
112	1	\N	2	production_order	52	2.000	consumed	2026-03-14 21:55:38.976186
113	1	\N	1	production_order	52	2.000	consumed	2026-03-14 21:55:38.976186
116	1	\N	6	production_order	51	1.000	consumed	2026-03-14 22:17:06.712812
117	1	\N	5	production_order	51	1.000	consumed	2026-03-14 22:17:18.622961
168	1	\N	4	production_order	79	1.000	consumed	2026-03-21 09:15:38.502682
169	1	\N	3	production_order	79	1.000	consumed	2026-03-21 09:15:45.987139
120	1	\N	1	production_order	56	1.000	consumed	2026-03-15 16:18:14.314752
121	1	\N	2	production_order	56	1.000	consumed	2026-03-15 16:18:14.314752
170	1	\N	5	production_order	84	6.000	consumed	2026-03-25 20:07:33.657594
118	1	\N	2	production_order	55	2.000	consumed	2026-03-15 16:18:14.314752
119	1	\N	1	production_order	55	2.000	consumed	2026-03-15 16:18:14.314752
171	1	\N	6	production_order	84	6.000	consumed	2026-03-25 20:07:33.657594
122	1	\N	6	production_order	54	1.000	consumed	2026-03-15 16:19:06.228685
123	1	\N	5	production_order	54	1.000	consumed	2026-03-15 16:19:16.324908
172	1	\N	1	production_order	85	20.000	consumed	2026-03-25 20:08:55.00208
173	1	\N	2	production_order	85	65.000	consumed	2026-03-25 20:08:55.00208
126	1	\N	2	production_order	59	1.000	consumed	2026-03-15 17:14:40.142873
127	1	\N	1	production_order	59	1.000	consumed	2026-03-15 17:14:40.142873
124	1	\N	2	production_order	58	2.000	consumed	2026-03-15 17:14:40.142873
125	1	\N	1	production_order	58	2.000	consumed	2026-03-15 17:14:40.142873
128	1	\N	6	production_order	57	1.000	consumed	2026-03-15 17:15:36.353402
129	1	\N	5	production_order	57	1.000	consumed	2026-03-15 17:15:46.300855
174	1	\N	4	production_order	86	1.000	consumed	2026-03-25 20:12:19.795701
175	1	\N	2	production_order	86	3.000	consumed	2026-03-25 20:12:19.795701
176	1	\N	1	production_order	86	2.000	consumed	2026-03-25 20:12:19.795701
130	1	\N	2	production_order	61	2.000	consumed	2026-03-15 18:00:53.09168
131	1	\N	1	production_order	61	2.000	consumed	2026-03-15 18:00:53.09168
132	1	\N	1	production_order	62	1.000	consumed	2026-03-15 18:00:53.09168
133	1	\N	2	production_order	62	1.000	consumed	2026-03-15 18:00:53.09168
134	1	\N	5	production_order	60	1.000	consumed	2026-03-15 18:02:19.894761
135	1	\N	6	production_order	60	1.000	consumed	2026-03-15 18:02:22.839118
136	1	\N	4	production_order	63	1.000	consumed	2026-03-15 18:04:07.464548
137	1	\N	3	production_order	63	1.000	consumed	2026-03-15 18:04:07.464548
177	1	\N	4	production_order	87	1.000	consumed	2026-03-25 20:19:14.426875
178	1	\N	2	production_order	87	3.000	consumed	2026-03-25 20:19:14.426875
180	1	\N	1	production_order	88	2.000	consumed	2026-03-25 20:19:59.91984
138	1	\N	2	production_order	65	4.000	consumed	2026-03-15 18:04:51.486813
139	1	\N	1	production_order	65	4.000	consumed	2026-03-15 18:04:51.486813
181	1	\N	2	production_order	88	10.000	consumed	2026-03-25 20:19:59.91984
140	1	\N	1	production_order	66	2.000	consumed	2026-03-15 18:04:51.486813
141	1	\N	2	production_order	66	2.000	consumed	2026-03-15 18:04:51.486813
142	1	\N	5	production_order	64	2.000	consumed	2026-03-15 18:05:22.467547
143	1	\N	6	production_order	64	2.000	consumed	2026-03-15 18:05:34.373211
144	1	\N	2	production_order	68	8.000	consumed	2026-03-15 19:22:28.929558
145	1	\N	1	production_order	68	8.000	consumed	2026-03-15 19:22:28.929558
146	1	\N	1	production_order	69	4.000	consumed	2026-03-15 19:22:28.929558
147	1	\N	2	production_order	69	4.000	consumed	2026-03-15 19:22:28.929558
148	1	\N	5	production_order	67	4.000	consumed	2026-03-15 19:23:21.597014
149	1	\N	6	production_order	67	4.000	consumed	2026-03-15 19:23:35.409361
152	1	\N	1	production_order	72	1.000	consumed	2026-03-17 23:07:03.561298
153	1	\N	2	production_order	72	1.000	consumed	2026-03-17 23:07:03.561298
150	1	\N	2	production_order	71	2.000	consumed	2026-03-17 23:07:03.561298
151	1	\N	1	production_order	71	2.000	consumed	2026-03-17 23:07:03.561298
154	1	\N	6	production_order	70	1.000	consumed	2026-03-17 23:08:02.508344
155	1	\N	5	production_order	70	1.000	consumed	2026-03-17 23:08:04.432006
158	1	\N	1	production_order	75	1.000	consumed	2026-03-18 00:05:18.286798
159	1	\N	2	production_order	75	1.000	consumed	2026-03-18 00:05:18.286798
156	1	\N	2	production_order	74	2.000	consumed	2026-03-18 00:05:18.286798
157	1	\N	1	production_order	74	2.000	consumed	2026-03-18 00:05:18.286798
160	1	\N	6	production_order	73	1.000	consumed	2026-03-18 00:05:27.050569
161	1	\N	5	production_order	73	1.000	consumed	2026-03-18 00:05:33.393975
179	1	\N	1	production_order	87	2.000	consumed	2026-03-25 20:19:14.426875
182	1	\N	4	production_order	89	3.000	cancelled	2026-03-25 21:11:05.725631
183	1	\N	2	production_order	89	9.000	cancelled	2026-03-25 21:11:05.725631
184	1	\N	1	production_order	89	6.000	cancelled	2026-03-25 21:11:05.725631
185	1	\N	4	production_order	90	3.000	cancelled	2026-03-25 21:25:45.533211
186	1	\N	2	production_order	90	9.000	cancelled	2026-03-25 21:25:45.533211
187	1	\N	1	production_order	90	6.000	cancelled	2026-03-25 21:25:45.533211
188	1	\N	4	production_order	91	3.000	cancelled	2026-03-25 22:10:14.91431
189	1	\N	2	production_order	91	9.000	cancelled	2026-03-25 22:10:14.91431
190	1	\N	1	production_order	91	6.000	cancelled	2026-03-25 22:10:14.91431
193	1	\N	2	production_order	94	18.000	consumed	2026-03-25 22:18:15.764667
194	1	\N	1	production_order	94	12.000	consumed	2026-03-25 22:18:15.764667
191	1	\N	1	production_order	93	4.000	consumed	2026-03-25 22:18:15.764667
192	1	\N	2	production_order	93	20.000	consumed	2026-03-25 22:18:15.764667
195	1	\N	4	production_order	92	4.000	consumed	2026-03-25 22:19:11.526302
196	1	\N	3	production_order	92	6.000	consumed	2026-03-25 22:19:11.526302
197	1	\N	4	production_order	92	2.000	consumed	2026-03-25 22:19:33.542675
200	1	\N	2	production_order	97	3.000	consumed	2026-03-25 23:55:50.407042
201	1	\N	1	production_order	97	2.000	consumed	2026-03-25 23:55:50.407042
198	1	\N	1	production_order	96	2.000	consumed	2026-03-25 23:55:50.407042
199	1	\N	2	production_order	96	10.000	consumed	2026-03-25 23:55:50.407042
202	1	\N	3	production_order	95	1.000	consumed	2026-03-26 00:30:21.712366
203	1	\N	4	production_order	95	1.000	consumed	2026-03-26 00:30:25.467912
204	1	\N	1	production_order	99	2.000	consumed	2026-03-28 18:43:34.774229
205	1	\N	2	production_order	99	10.000	consumed	2026-03-28 18:43:34.774229
206	1	\N	2	production_order	100	3.000	consumed	2026-03-28 18:43:34.774229
207	1	\N	1	production_order	100	2.000	consumed	2026-03-28 18:43:34.774229
208	1	\N	4	production_order	98	1.000	consumed	2026-03-29 10:30:25.72529
209	1	\N	3	production_order	98	1.000	consumed	2026-03-29 10:30:28.436773
210	1	\N	1	production_order	102	2.000	consumed	2026-03-29 13:51:12.029754
211	1	\N	2	production_order	102	10.000	consumed	2026-03-29 13:51:12.029754
212	1	\N	2	production_order	103	3.000	consumed	2026-03-29 13:51:12.029754
213	1	\N	1	production_order	103	2.000	consumed	2026-03-29 13:51:12.029754
214	1	\N	4	production_order	101	1.000	consumed	2026-03-29 13:51:43.152788
215	1	\N	3	production_order	101	1.000	consumed	2026-03-29 14:00:21.708922
218	1	\N	2	production_order	106	3.000	consumed	2026-03-29 15:58:31.47215
219	1	\N	1	production_order	106	2.000	consumed	2026-03-29 15:58:31.47215
216	1	\N	1	production_order	105	2.000	consumed	2026-03-29 15:58:31.47215
217	1	\N	2	production_order	105	10.000	consumed	2026-03-29 15:58:31.47215
220	1	\N	3	production_order	104	1.000	cancelled	2026-03-29 15:59:31.914941
221	1	\N	4	production_order	104	1.000	cancelled	2026-03-29 16:06:50.23336
222	1	\N	4	production_order	107	1.000	consumed	2026-04-02 23:01:24.709929
223	1	\N	3	production_order	107	1.000	consumed	2026-04-02 23:01:24.709929
\.


--
-- Data for Name: taxonomies; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.taxonomies (id, empresa_id, type, name, parentid) FROM stdin;
1	1	IVA	Gravado 21.00 %	\N
2	1	IVA	Gravado 10.50 %	\N
4	1	Brand	Standard	\N
5	1	Family	General	\N
6	1	Unit	Unidades	\N
7	1	Material	Seda	\N
8	1	Material	Nylon	\N
9	1	Material	Tela	\N
10	1	Line	Invierno	\N
11	1	Line	Verano	\N
12	1	Line	Otoño	\N
13	1	Group	Nuevos	\N
14	1	Group	Clase Anterior	\N
15	1	Unit	Metros	\N
16	1	Season	Invierno	\N
18	1	Season	Verano	\N
19	1	Brand	Premium	\N
20	1	IVA	Excento	\N
21	1	Classification	nueva Clasi	\N
22	1	Type	Nuevo Tipo	\N
23	1	Type	Viejo	\N
24	1	Classification	Vieja Cla	\N
25	1	SubFamily	Familia COLOX	\N
26	1	Category	Nueva CAT	\N
33	3	IVA	Gravado 21.00 %	\N
34	3	IVA	Gravado 10.50 %	\N
35	3	IVA	Exento	\N
36	2	IVA	Gravado 21.00 %	\N
37	2	IVA	Gravado 10.50 %	\N
38	2	IVA	Exento	\N
45	1	Family	REMERAS	\N
46	1	Family	PANTALONES	\N
47	1	Family	BUZOS	\N
48	1	Material	ALGODON	\N
54	1	IVA	Exento	\N
55	1	SubFamily	Familia TEX	\N
\.


--
-- Data for Name: user_devices; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.user_devices (id, user_id, fingerprint_hash, device_info, last_login, created_at) FROM stdin;
\.


--
-- Data for Name: users; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.users (id, empresa_id, username, passwordhash, role, realname, createdat, salespersonid, roleid, pointsofsale_id, default_caja_id, default_sector_id, is_active, custom_max_devices) FROM stdin;
2	1	mirta	$2b$10$ijXSyLzxOzJTNIENNJF1n.kk4KnVXflA8F5vGBlmGCBP/KrsSsGmS	Sales	Mirta Perez	2026-03-01 17:58:06.413544	1	2	\N	\N	\N	t	\N
4	2	admin2	$2b$10$U13RLi.xq3lyKDNyJ2tnIusWLfRsuI7VHK5nd/WqUcXI9AGJqHi4K	Admin	Administrador MONSA	2026-03-01 19:27:43.204043	\N	1	\N	\N	\N	t	\N
5	1	pedro	$2b$10$4tYkHsDR02/eV1PDE.NMV.n1GZVwpyzM1kjBcXlzUy0nCG66BLjIa	Sales	Pedro Bueno	2026-03-02 13:12:21.600063	4	2	\N	\N	\N	t	\N
1	1	admin	$2b$10$AOKdg8oJ4l0zMfOuyle0xu0tV04.WfvpxO.l9sIOReq5dAwxh.gIm	SUPERADMIN	Administrador Global	2026-03-01 15:06:26.5236	\N	1	\N	\N	\N	t	\N
3	1	pos	$2b$10$uEVufZQJo3L8f3WdK/CDs.HOFeUgTH1r1md2Dav7XkHvDBrrc3tk6	Admin	Punto VTA1	2026-03-01 18:51:11.806202	\N	\N	\N	\N	\N	t	\N
\.


--
-- Data for Name: variants; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.variants (id, empresa_id, articleid, colorid, sizeid, barcode, barcode_proveedor, stockquantity, minstock, maxstock, costo_reposicion, margen_seguridad, margin_alert, last_buy_date, stock_reserved, production_cost, last_real_cost, costo_promedio, costo_ultima_compra, landed_cost_coefficient, product_type) FROM stdin;
27	1	5	2	3	remokh-NEG-L	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
41	1	5	4	3	remokh-VER-L	\N	0.00	0.00	0.00	0	20	f	\N	0.000	11504.00	11504.00	0.00	0.00	1.00	REVENTA
177	1	5	4	12	remokh-VER-XXL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
20	1	3	1	1	rem2-BLA-S	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
16	1	3	3	3	rem2-ROJ-L	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
2	1	2	1	3	rem-BLA-L	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
7	1	2	3	2	rem-ROJ-M	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
81	1	2	4	1	rem-VER-S	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
279	1	9	7	5	BZO01-FLU-NS	\N	230.00	40.00	0.00	12000	20	t	2026-03-28 14:35:59.16008	0.000	0.00	0.00	6531.15	12000.00	1.00	REVENTA
117	1	8	4	4	PNT0014-VER-XL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
26	1	5	1	3	remokh-BLA-L	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
174	1	5	1	12	remokh-BLA-XXL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
23	1	3	1	4	rem2-BLA-XL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
29	1	5	1	2	remokh-BLA-M	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
17	1	3	1	2	rem2-BLA-M	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
21	1	3	2	1	rem2-NEG-S	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
24	1	3	2	4	rem2-NEG-XL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
15	1	3	2	3	rem2-NEG-L	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
18	1	3	2	2	rem2-NEG-M	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
35	1	5	1	4	remokh-BLA-XL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
33	1	5	2	1	remokh-NEG-S	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
36	1	5	2	4	remokh-NEG-XL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
175	1	5	2	12	remokh-NEG-XXL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
28	1	5	3	3	remokh-ROJ-L	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
34	1	5	3	1	remokh-ROJ-S	\N	0.00	6.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
90	1	6	1	2	PNT001-BLA-M	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
22	1	3	3	1	rem2-ROJ-S	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
25	1	3	3	4	rem2-ROJ-XL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
176	1	5	3	12	remokh-ROJ-XXL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
31	1	5	3	2	remokh-ROJ-M	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
19	1	3	3	2	rem2-ROJ-M	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
61	1	3	4	2	rem2-VER-M	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
57	1	3	4	3	rem2-VER-L	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
69	1	3	4	4	rem2-VER-XL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
5	1	2	1	2	rem-BLA-M	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
256	1	3	3	12	rem2-ROJ-XXL	\N	1.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
114	1	8	1	4	PNT0014-BLA-XL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
106	1	8	1	2	PNT0014-BLA-M	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
53	1	5	4	4	remokh-VER-XL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
45	1	5	4	2	remokh-VER-M	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
110	1	8	1	1	PNT0014-BLA-S	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
14	1	3	1	3	rem2-BLA-L	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
65	1	3	4	1	rem2-VER-S	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
8	1	2	1	1	rem-BLA-S	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
11	1	2	1	4	rem-BLA-XL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
3	1	2	2	3	rem-NEG-L	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
6	1	2	2	2	rem-NEG-M	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
9	1	2	2	1	rem-NEG-S	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
4	1	2	3	3	rem-ROJ-L	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
10	1	2	3	1	rem-ROJ-S	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
13	1	2	3	4	rem-ROJ-XL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
73	1	2	4	3	rem-VER-L	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
77	1	2	4	2	rem-VER-M	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
155	1	8	2	12	PNT0014-NEG-XXL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
86	1	6	1	3	PNT001-BLA-L	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
103	1	8	2	3	PNT0014-NEG-L	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
98	1	6	1	4	PNT001-BLA-XL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
94	1	6	1	1	PNT001-BLA-S	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
91	1	6	2	2	PNT001-NEG-M	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
95	1	6	2	1	PNT001-NEG-S	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
87	1	6	2	3	PNT001-NEG-L	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
99	1	6	2	4	PNT001-NEG-XL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
88	1	6	3	3	PNT001-ROJ-L	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
136	1	6	3	12	PNT001-ROJ-XXL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
100	1	6	3	4	PNT001-ROJ-XL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
96	1	6	3	1	PNT001-ROJ-S	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
97	1	6	4	1	PNT001-VER-S	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
101	1	6	4	4	PNT001-VER-XL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
89	1	6	4	3	PNT001-VER-L	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
137	1	6	4	12	PNT001-VER-XXL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
115	1	8	2	4	PNT0014-NEG-XL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
112	1	8	3	1	PNT0014-ROJ-S	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
104	1	8	3	3	PNT0014-ROJ-L	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
113	1	8	4	1	PNT0014-VER-S	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
157	1	8	4	12	PNT0014-VER-XXL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
105	1	8	4	3	PNT0014-VER-L	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
85	1	2	4	4	rem-VER-XL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
32	1	5	1	1	remokh-BLA-S	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
30	1	5	2	2	remokh-NEG-M	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
37	1	5	3	4	remokh-ROJ-XL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
49	1	5	4	1	remokh-VER-S	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
254	1	3	1	12	rem2-BLA-XXL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
255	1	3	2	12	rem2-NEG-XXL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
257	1	3	4	12	rem2-VER-XXL	\N	67.00	0.00	0.00	0	20	f	\N	0.000	3462.00	3462.00	0.00	0.00	1.00	REVENTA
12	1	2	2	4	rem-NEG-XL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
134	1	6	1	12	PNT001-BLA-XXL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
135	1	6	2	12	PNT001-NEG-XXL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
92	1	6	3	2	PNT001-ROJ-M	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
93	1	6	4	2	PNT001-VER-M	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
280	1	9	7	7	BZO01-FLU-NXL	\N	591.00	20.00	0.00	8650	20	t	2026-03-21 17:53:17.647945	0.000	0.00	0.00	8399.61	8660.00	1.00	REVENTA
278	1	9	7	6	BZO01-FLU-NL	\N	470.00	50.00	0.00	10000	20	t	2026-03-27 09:57:16.067338	0.000	0.00	0.00	8210.41	10000.00	1.00	REVENTA
154	1	8	1	12	PNT0014-BLA-XXL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
102	1	8	1	3	PNT0014-BLA-L	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
111	1	8	2	1	PNT0014-NEG-S	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
107	1	8	2	2	PNT0014-NEG-M	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
156	1	8	3	12	PNT0014-ROJ-XXL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
116	1	8	3	4	PNT0014-ROJ-XL	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
108	1	8	3	2	PNT0014-ROJ-M	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
109	1	8	4	2	PNT0014-VER-M	\N	0.00	0.00	0.00	0	20	f	\N	0.000	0.00	0.00	0.00	0.00	1.00	REVENTA
\.


--
-- Data for Name: warehouses; Type: TABLE DATA; Schema: public; Owner: lsplacona
--

COPY public.warehouses (id, empresa_id, name, type, is_default, createdat) FROM stdin;
1	1	Almacén Principal (Materia Prima)	MP	t	2026-03-09 19:18:45.604044
2	1	Depósito Producción (WIP)	WIP	f	2026-03-09 19:18:45.604044
3	1	Almacén Central (Prod. Terminados)	PT	t	2026-03-09 19:18:45.604044
4	1	Depósito Semielaborados (SE)	SE	f	2026-03-10 23:22:00.875689
\.


--
-- Name: afip_config_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.afip_config_id_seq', 1, true);


--
-- Name: approval_requests_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.approval_requests_id_seq', 23, true);


--
-- Name: articles_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.articles_id_seq', 9, true);


--
-- Name: cajas_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.cajas_id_seq', 6, true);


--
-- Name: centros_costo_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.centros_costo_id_seq', 15, true);


--
-- Name: colors_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.colors_id_seq', 10, true);


--
-- Name: company_settings_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.company_settings_id_seq', 16, true);


--
-- Name: cuentas_corrientes_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.cuentas_corrientes_id_seq', 177, true);


--
-- Name: curvas_talles_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.curvas_talles_id_seq', 5, true);


--
-- Name: customers_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.customers_id_seq', 19, true);


--
-- Name: customertickets_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.customertickets_id_seq', 4, true);


--
-- Name: dailycash_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.dailycash_id_seq', 6, true);


--
-- Name: empresas_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.empresas_id_seq', 3, true);


--
-- Name: inboundshipmentitems_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.inboundshipmentitems_id_seq', 10, true);


--
-- Name: inboundshipments_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.inboundshipments_id_seq', 6, true);


--
-- Name: inputs_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.inputs_id_seq', 7, true);


--
-- Name: ivaconditions_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.ivaconditions_id_seq', 5853, true);


--
-- Name: ivasettlements_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.ivasettlements_id_seq', 1, false);


--
-- Name: label_print_history_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.label_print_history_id_seq', 235, true);


--
-- Name: labor_items_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.labor_items_id_seq', 1, false);


--
-- Name: labor_operations_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.labor_operations_id_seq', 7, true);


--
-- Name: labor_sectors_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.labor_sectors_id_seq', 1, false);


--
-- Name: licence_payments_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.licence_payments_id_seq', 1, false);


--
-- Name: manualremitoitems_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.manualremitoitems_id_seq', 41, true);


--
-- Name: manualremitos_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.manualremitos_id_seq', 28, true);


--
-- Name: medios_pago_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.medios_pago_id_seq', 1, false);


--
-- Name: movimientos_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.movimientos_id_seq', 173, true);


--
-- Name: paletas_colores_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.paletas_colores_id_seq', 4, true);


--
-- Name: payment_orders_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.payment_orders_id_seq', 10, true);


--
-- Name: paymentconditions_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.paymentconditions_id_seq', 10086, true);


--
-- Name: payments_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.payments_id_seq', 91, true);


--
-- Name: pointsofsale_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.pointsofsale_id_seq', 3, true);


--
-- Name: pricehistory_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.pricehistory_id_seq', 1, false);


--
-- Name: pricelists_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.pricelists_id_seq', 3151, true);


--
-- Name: prices_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.prices_id_seq', 200, true);


--
-- Name: production_order_items_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.production_order_items_id_seq', 147, true);


--
-- Name: production_orders_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.production_orders_id_seq', 107, true);


--
-- Name: production_sectors_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.production_sectors_id_seq', 12, true);


--
-- Name: provider_prices_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.provider_prices_id_seq', 36, true);


--
-- Name: providerclassifications_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.providerclassifications_id_seq', 12591, true);


--
-- Name: providercontacts_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.providercontacts_id_seq', 48, true);


--
-- Name: providers_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.providers_id_seq', 11, true);


--
-- Name: purchase_order_items_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.purchase_order_items_id_seq', 41, true);


--
-- Name: purchase_orders_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.purchase_orders_id_seq', 34, true);


--
-- Name: purchaseitems_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.purchaseitems_id_seq', 68, true);


--
-- Name: purchases_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.purchases_id_seq', 55, true);


--
-- Name: quote_details_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.quote_details_id_seq', 30, true);


--
-- Name: quote_item_prices_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.quote_item_prices_id_seq', 36, true);


--
-- Name: quote_offers_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.quote_offers_id_seq', 1, false);


--
-- Name: quote_requests_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.quote_requests_id_seq', 33, true);


--
-- Name: receipts_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.receipts_id_seq', 20, true);


--
-- Name: recipe_items_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.recipe_items_id_seq', 96, true);


--
-- Name: recipe_labor_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.recipe_labor_id_seq', 14, true);


--
-- Name: recipes_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.recipes_id_seq', 18, true);


--
-- Name: roles_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.roles_id_seq', 5, true);


--
-- Name: sale_order_items_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.sale_order_items_id_seq', 1, false);


--
-- Name: sale_orders_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.sale_orders_id_seq', 1, false);


--
-- Name: saleitems_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.saleitems_id_seq', 225, true);


--
-- Name: sales_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.sales_id_seq', 136, true);


--
-- Name: salespersons_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.salespersons_id_seq', 6, true);


--
-- Name: sizegrids_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.sizegrids_id_seq', 2, true);


--
-- Name: sizes_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.sizes_id_seq', 16, true);


--
-- Name: stock_by_warehouse_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.stock_by_warehouse_id_seq', 14, true);


--
-- Name: stock_reservations_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.stock_reservations_id_seq', 223, true);


--
-- Name: taxonomies_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.taxonomies_id_seq', 55, true);


--
-- Name: user_devices_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.user_devices_id_seq', 1, false);


--
-- Name: users_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.users_id_seq', 5, true);


--
-- Name: variants_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.variants_id_seq', 280, true);


--
-- Name: warehouses_id_seq; Type: SEQUENCE SET; Schema: public; Owner: lsplacona
--

SELECT pg_catalog.setval('public.warehouses_id_seq', 4, true);


--
-- Name: afip_config afip_config_empresa_id_key; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.afip_config
    ADD CONSTRAINT afip_config_empresa_id_key UNIQUE (empresa_id);


--
-- Name: afip_config afip_config_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.afip_config
    ADD CONSTRAINT afip_config_pkey PRIMARY KEY (id);


--
-- Name: approval_requests approval_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.approval_requests
    ADD CONSTRAINT approval_requests_pkey PRIMARY KEY (id);


--
-- Name: articles articles_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.articles
    ADD CONSTRAINT articles_pkey PRIMARY KEY (id);


--
-- Name: cajas cajas_empresa_id_nombre_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.cajas
    ADD CONSTRAINT cajas_empresa_id_nombre_key UNIQUE (empresa_id, nombre);


--
-- Name: cajas cajas_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.cajas
    ADD CONSTRAINT cajas_pkey PRIMARY KEY (id);


--
-- Name: centros_costo centros_costo_empresa_id_nombre_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.centros_costo
    ADD CONSTRAINT centros_costo_empresa_id_nombre_key UNIQUE (empresa_id, nombre);


--
-- Name: centros_costo centros_costo_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.centros_costo
    ADD CONSTRAINT centros_costo_pkey PRIMARY KEY (id);


--
-- Name: colors colors_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.colors
    ADD CONSTRAINT colors_pkey PRIMARY KEY (id);


--
-- Name: company_settings company_settings_empresa_id_clave_key; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.company_settings
    ADD CONSTRAINT company_settings_empresa_id_clave_key UNIQUE (empresa_id, clave);


--
-- Name: company_settings company_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.company_settings
    ADD CONSTRAINT company_settings_pkey PRIMARY KEY (id);


--
-- Name: cuentas_corrientes cuentas_corrientes_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.cuentas_corrientes
    ADD CONSTRAINT cuentas_corrientes_pkey PRIMARY KEY (id);


--
-- Name: curvas_talles curvas_talles_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.curvas_talles
    ADD CONSTRAINT curvas_talles_pkey PRIMARY KEY (id);


--
-- Name: customers customers_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_pkey PRIMARY KEY (id);


--
-- Name: customertickets customertickets_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.customertickets
    ADD CONSTRAINT customertickets_pkey PRIMARY KEY (id);


--
-- Name: dailycash dailycash_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.dailycash
    ADD CONSTRAINT dailycash_pkey PRIMARY KEY (id);


--
-- Name: ecommerce_settings ecommerce_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.ecommerce_settings
    ADD CONSTRAINT ecommerce_settings_pkey PRIMARY KEY (empresa_id);


--
-- Name: ecommerce_settings ecommerce_settings_store_slug_key; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.ecommerce_settings
    ADD CONSTRAINT ecommerce_settings_store_slug_key UNIQUE (store_slug);


--
-- Name: empresas empresas_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.empresas
    ADD CONSTRAINT empresas_pkey PRIMARY KEY (id);


--
-- Name: empresas empresas_uuid_key; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.empresas
    ADD CONSTRAINT empresas_uuid_key UNIQUE (uuid);


--
-- Name: inboundshipmentitems inboundshipmentitems_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.inboundshipmentitems
    ADD CONSTRAINT inboundshipmentitems_pkey PRIMARY KEY (id);


--
-- Name: inboundshipments inboundshipments_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.inboundshipments
    ADD CONSTRAINT inboundshipments_pkey PRIMARY KEY (id);


--
-- Name: inputs inputs_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.inputs
    ADD CONSTRAINT inputs_pkey PRIMARY KEY (id);


--
-- Name: ivaconditions ivaconditions_name_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ivaconditions
    ADD CONSTRAINT ivaconditions_name_key UNIQUE (name);


--
-- Name: ivaconditions ivaconditions_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ivaconditions
    ADD CONSTRAINT ivaconditions_pkey PRIMARY KEY (id);


--
-- Name: ivasettlements ivasettlements_empresa_id_year_month_key; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.ivasettlements
    ADD CONSTRAINT ivasettlements_empresa_id_year_month_key UNIQUE (empresa_id, year, month);


--
-- Name: ivasettlements ivasettlements_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.ivasettlements
    ADD CONSTRAINT ivasettlements_pkey PRIMARY KEY (id);


--
-- Name: label_print_history label_print_history_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.label_print_history
    ADD CONSTRAINT label_print_history_pkey PRIMARY KEY (id);


--
-- Name: label_print_history label_print_history_serial_number_key; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.label_print_history
    ADD CONSTRAINT label_print_history_serial_number_key UNIQUE (serial_number);


--
-- Name: labor_items labor_items_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.labor_items
    ADD CONSTRAINT labor_items_pkey PRIMARY KEY (id);


--
-- Name: labor_operations labor_operations_empresa_id_name_key; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.labor_operations
    ADD CONSTRAINT labor_operations_empresa_id_name_key UNIQUE (empresa_id, name);


--
-- Name: labor_operations labor_operations_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.labor_operations
    ADD CONSTRAINT labor_operations_pkey PRIMARY KEY (id);


--
-- Name: labor_sectors labor_sectors_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.labor_sectors
    ADD CONSTRAINT labor_sectors_pkey PRIMARY KEY (id);


--
-- Name: licence_payments licence_payments_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.licence_payments
    ADD CONSTRAINT licence_payments_pkey PRIMARY KEY (id);


--
-- Name: manualremitoitems manualremitoitems_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.manualremitoitems
    ADD CONSTRAINT manualremitoitems_pkey PRIMARY KEY (id);


--
-- Name: manualremitos manualremitos_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.manualremitos
    ADD CONSTRAINT manualremitos_pkey PRIMARY KEY (id);


--
-- Name: medios_pago medios_pago_empresa_id_nombre_key; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.medios_pago
    ADD CONSTRAINT medios_pago_empresa_id_nombre_key UNIQUE (empresa_id, nombre);


--
-- Name: medios_pago medios_pago_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.medios_pago
    ADD CONSTRAINT medios_pago_pkey PRIMARY KEY (id);


--
-- Name: movimientos movimientos_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.movimientos
    ADD CONSTRAINT movimientos_pkey PRIMARY KEY (id);


--
-- Name: paletas_colores paletas_colores_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.paletas_colores
    ADD CONSTRAINT paletas_colores_pkey PRIMARY KEY (id);


--
-- Name: payment_orders payment_orders_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.payment_orders
    ADD CONSTRAINT payment_orders_pkey PRIMARY KEY (id);


--
-- Name: paymentconditions paymentconditions_name_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.paymentconditions
    ADD CONSTRAINT paymentconditions_name_key UNIQUE (name);


--
-- Name: paymentconditions paymentconditions_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.paymentconditions
    ADD CONSTRAINT paymentconditions_pkey PRIMARY KEY (id);


--
-- Name: payments payments_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_pkey PRIMARY KEY (id);


--
-- Name: pointsofsale pointsofsale_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.pointsofsale
    ADD CONSTRAINT pointsofsale_pkey PRIMARY KEY (id);


--
-- Name: pricehistory pricehistory_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.pricehistory
    ADD CONSTRAINT pricehistory_pkey PRIMARY KEY (id);


--
-- Name: pricelists pricelists_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.pricelists
    ADD CONSTRAINT pricelists_pkey PRIMARY KEY (id);


--
-- Name: prices prices_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.prices
    ADD CONSTRAINT prices_pkey PRIMARY KEY (id);


--
-- Name: production_order_items production_order_items_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.production_order_items
    ADD CONSTRAINT production_order_items_pkey PRIMARY KEY (id);


--
-- Name: production_orders production_orders_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.production_orders
    ADD CONSTRAINT production_orders_pkey PRIMARY KEY (id);


--
-- Name: production_sectors production_sectors_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.production_sectors
    ADD CONSTRAINT production_sectors_pkey PRIMARY KEY (id);


--
-- Name: provider_prices provider_prices_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.provider_prices
    ADD CONSTRAINT provider_prices_pkey PRIMARY KEY (id);


--
-- Name: providerclassifications providerclassifications_name_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.providerclassifications
    ADD CONSTRAINT providerclassifications_name_key UNIQUE (name);


--
-- Name: providerclassifications providerclassifications_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.providerclassifications
    ADD CONSTRAINT providerclassifications_pkey PRIMARY KEY (id);


--
-- Name: providercontacts providercontacts_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.providercontacts
    ADD CONSTRAINT providercontacts_pkey PRIMARY KEY (id);


--
-- Name: providers providers_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.providers
    ADD CONSTRAINT providers_pkey PRIMARY KEY (id);


--
-- Name: purchase_order_items purchase_order_items_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.purchase_order_items
    ADD CONSTRAINT purchase_order_items_pkey PRIMARY KEY (id);


--
-- Name: purchase_orders purchase_orders_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.purchase_orders
    ADD CONSTRAINT purchase_orders_pkey PRIMARY KEY (id);


--
-- Name: purchaseitems purchaseitems_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.purchaseitems
    ADD CONSTRAINT purchaseitems_pkey PRIMARY KEY (id);


--
-- Name: purchases purchases_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.purchases
    ADD CONSTRAINT purchases_pkey PRIMARY KEY (id);


--
-- Name: quote_details quote_details_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.quote_details
    ADD CONSTRAINT quote_details_pkey PRIMARY KEY (id);


--
-- Name: quote_item_prices quote_item_prices_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.quote_item_prices
    ADD CONSTRAINT quote_item_prices_pkey PRIMARY KEY (id);


--
-- Name: quote_offers quote_offers_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.quote_offers
    ADD CONSTRAINT quote_offers_pkey PRIMARY KEY (id);


--
-- Name: quote_requests quote_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.quote_requests
    ADD CONSTRAINT quote_requests_pkey PRIMARY KEY (id);


--
-- Name: receipts receipts_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.receipts
    ADD CONSTRAINT receipts_pkey PRIMARY KEY (id);


--
-- Name: recipe_items recipe_items_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.recipe_items
    ADD CONSTRAINT recipe_items_pkey PRIMARY KEY (id);


--
-- Name: recipe_labor recipe_labor_recipe_id_labor_id_key; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.recipe_labor
    ADD CONSTRAINT recipe_labor_recipe_id_labor_id_key UNIQUE (recipe_id, labor_id);


--
-- Name: recipes recipes_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.recipes
    ADD CONSTRAINT recipes_pkey PRIMARY KEY (id);


--
-- Name: roles roles_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (id);


--
-- Name: saas_settings saas_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.saas_settings
    ADD CONSTRAINT saas_settings_pkey PRIMARY KEY (clave);


--
-- Name: sale_order_items sale_order_items_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.sale_order_items
    ADD CONSTRAINT sale_order_items_pkey PRIMARY KEY (id);


--
-- Name: sale_orders sale_orders_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.sale_orders
    ADD CONSTRAINT sale_orders_pkey PRIMARY KEY (id);


--
-- Name: saleitems saleitems_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.saleitems
    ADD CONSTRAINT saleitems_pkey PRIMARY KEY (id);


--
-- Name: sales sales_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_pkey PRIMARY KEY (id);


--
-- Name: salespersons salespersons_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.salespersons
    ADD CONSTRAINT salespersons_pkey PRIMARY KEY (id);


--
-- Name: sizegrids sizegrids_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sizegrids
    ADD CONSTRAINT sizegrids_pkey PRIMARY KEY (id);


--
-- Name: sizes sizes_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.sizes
    ADD CONSTRAINT sizes_pkey PRIMARY KEY (id);


--
-- Name: stock_by_warehouse stock_by_warehouse_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.stock_by_warehouse
    ADD CONSTRAINT stock_by_warehouse_pkey PRIMARY KEY (id);


--
-- Name: stock_reservations stock_reservations_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.stock_reservations
    ADD CONSTRAINT stock_reservations_pkey PRIMARY KEY (id);


--
-- Name: taxonomies taxonomies_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.taxonomies
    ADD CONSTRAINT taxonomies_pkey PRIMARY KEY (id);


--
-- Name: articles uk_article_sku_empresa; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.articles
    ADD CONSTRAINT uk_article_sku_empresa UNIQUE (empresa_id, sku);


--
-- Name: colors uk_color_palette_empresa; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.colors
    ADD CONSTRAINT uk_color_palette_empresa UNIQUE (empresa_id, paletaid, code);


--
-- Name: curvas_talles uk_curva_empresa; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.curvas_talles
    ADD CONSTRAINT uk_curva_empresa UNIQUE (empresa_id, nombre);


--
-- Name: customers uk_customer_taxid_empresa; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT uk_customer_taxid_empresa UNIQUE (empresa_id, taxid);


--
-- Name: paletas_colores uk_paleta_empresa; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.paletas_colores
    ADD CONSTRAINT uk_paleta_empresa UNIQUE (empresa_id, nombre);


--
-- Name: pricelists uk_pricelist_empresa; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.pricelists
    ADD CONSTRAINT uk_pricelist_empresa UNIQUE (empresa_id, name);


--
-- Name: providers uk_provider_taxid_empresa; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.providers
    ADD CONSTRAINT uk_provider_taxid_empresa UNIQUE (empresa_id, taxid);


--
-- Name: pointsofsale uk_ptovta_number_empresa; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.pointsofsale
    ADD CONSTRAINT uk_ptovta_number_empresa UNIQUE (empresa_id, number);


--
-- Name: roles uk_role_name_empresa; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT uk_role_name_empresa UNIQUE (empresa_id, name);


--
-- Name: sizes uk_size_grid_empresa; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.sizes
    ADD CONSTRAINT uk_size_grid_empresa UNIQUE (empresa_id, gridid, code);


--
-- Name: stock_by_warehouse uk_stock_by_warehouse; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.stock_by_warehouse
    ADD CONSTRAINT uk_stock_by_warehouse UNIQUE (empresa_id, warehouse_id, variant_id, input_id);


--
-- Name: taxonomies uk_taxonomy_empresa; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.taxonomies
    ADD CONSTRAINT uk_taxonomy_empresa UNIQUE (empresa_id, type, name);


--
-- Name: variants uk_variant_combination_empresa; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.variants
    ADD CONSTRAINT uk_variant_combination_empresa UNIQUE (empresa_id, articleid, colorid, sizeid);


--
-- Name: user_devices user_devices_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.user_devices
    ADD CONSTRAINT user_devices_pkey PRIMARY KEY (id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: users users_username_key; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_username_key UNIQUE (username);


--
-- Name: variants variants_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.variants
    ADD CONSTRAINT variants_pkey PRIMARY KEY (id);


--
-- Name: warehouses warehouses_pkey; Type: CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.warehouses
    ADD CONSTRAINT warehouses_pkey PRIMARY KEY (id);


--
-- Name: idx_afip_config_empresa; Type: INDEX; Schema: public; Owner: lsplacona
--

CREATE INDEX idx_afip_config_empresa ON public.afip_config USING btree (empresa_id);


--
-- Name: idx_articles_empresa; Type: INDEX; Schema: public; Owner: lsplacona
--

CREATE INDEX idx_articles_empresa ON public.articles USING btree (empresa_id);


--
-- Name: idx_cajas_empresa; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_cajas_empresa ON public.cajas USING btree (empresa_id);


--
-- Name: idx_colors_empresa; Type: INDEX; Schema: public; Owner: lsplacona
--

CREATE INDEX idx_colors_empresa ON public.colors USING btree (empresa_id);


--
-- Name: idx_curvas_empresa; Type: INDEX; Schema: public; Owner: lsplacona
--

CREATE INDEX idx_curvas_empresa ON public.curvas_talles USING btree (empresa_id);


--
-- Name: idx_customers_empresa; Type: INDEX; Schema: public; Owner: lsplacona
--

CREATE INDEX idx_customers_empresa ON public.customers USING btree (empresa_id);


--
-- Name: idx_dailycash_empresa; Type: INDEX; Schema: public; Owner: lsplacona
--

CREATE INDEX idx_dailycash_empresa ON public.dailycash USING btree (empresa_id);


--
-- Name: idx_inboundshipments_empresa; Type: INDEX; Schema: public; Owner: lsplacona
--

CREATE INDEX idx_inboundshipments_empresa ON public.inboundshipments USING btree (empresa_id);


--
-- Name: idx_ivaconditions_empresa; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_ivaconditions_empresa ON public.ivaconditions USING btree (empresa_id);


--
-- Name: idx_movimientos_empresa; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_movimientos_empresa ON public.movimientos USING btree (empresa_id);


--
-- Name: idx_movimientos_estado; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_movimientos_estado ON public.movimientos USING btree (estado);


--
-- Name: idx_movimientos_fecha; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_movimientos_fecha ON public.movimientos USING btree (created_at);


--
-- Name: idx_movimientos_tipo; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_movimientos_tipo ON public.movimientos USING btree (tipo);


--
-- Name: idx_paletas_empresa; Type: INDEX; Schema: public; Owner: lsplacona
--

CREATE INDEX idx_paletas_empresa ON public.paletas_colores USING btree (empresa_id);


--
-- Name: idx_paymentconditions_empresa; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_paymentconditions_empresa ON public.paymentconditions USING btree (empresa_id);


--
-- Name: idx_payments_empresa; Type: INDEX; Schema: public; Owner: lsplacona
--

CREATE INDEX idx_payments_empresa ON public.payments USING btree (empresa_id);


--
-- Name: idx_pricelists_empresa; Type: INDEX; Schema: public; Owner: lsplacona
--

CREATE INDEX idx_pricelists_empresa ON public.pricelists USING btree (empresa_id);


--
-- Name: idx_prices_empresa; Type: INDEX; Schema: public; Owner: lsplacona
--

CREATE INDEX idx_prices_empresa ON public.prices USING btree (empresa_id);


--
-- Name: idx_provider_contacts_providerid; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_provider_contacts_providerid ON public.providercontacts USING btree (providerid);


--
-- Name: idx_providerclassifications_empresa; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_providerclassifications_empresa ON public.providerclassifications USING btree (empresa_id);


--
-- Name: idx_purchases_date; Type: INDEX; Schema: public; Owner: lsplacona
--

CREATE INDEX idx_purchases_date ON public.purchases USING btree (docdate);


--
-- Name: idx_purchases_empresa; Type: INDEX; Schema: public; Owner: lsplacona
--

CREATE INDEX idx_purchases_empresa ON public.purchases USING btree (empresa_id);


--
-- Name: idx_purchases_provider_date; Type: INDEX; Schema: public; Owner: lsplacona
--

CREATE INDEX idx_purchases_provider_date ON public.purchases USING btree (providerid, docdate);


--
-- Name: idx_saleitems_empresa; Type: INDEX; Schema: public; Owner: lsplacona
--

CREATE INDEX idx_saleitems_empresa ON public.saleitems USING btree (empresa_id);


--
-- Name: idx_sales_empresa; Type: INDEX; Schema: public; Owner: lsplacona
--

CREATE INDEX idx_sales_empresa ON public.sales USING btree (empresa_id);


--
-- Name: idx_salespersons_empresa; Type: INDEX; Schema: public; Owner: lsplacona
--

CREATE INDEX idx_salespersons_empresa ON public.salespersons USING btree (empresa_id);


--
-- Name: idx_sizegrids_empresa; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_sizegrids_empresa ON public.sizegrids USING btree (empresa_id);


--
-- Name: idx_sizes_empresa; Type: INDEX; Schema: public; Owner: lsplacona
--

CREATE INDEX idx_sizes_empresa ON public.sizes USING btree (empresa_id);


--
-- Name: idx_stock_reservations_empresa; Type: INDEX; Schema: public; Owner: lsplacona
--

CREATE INDEX idx_stock_reservations_empresa ON public.stock_reservations USING btree (empresa_id, status);


--
-- Name: idx_taxonomies_empresa; Type: INDEX; Schema: public; Owner: lsplacona
--

CREATE INDEX idx_taxonomies_empresa ON public.taxonomies USING btree (empresa_id);


--
-- Name: idx_variants_empresa; Type: INDEX; Schema: public; Owner: lsplacona
--

CREATE INDEX idx_variants_empresa ON public.variants USING btree (empresa_id);


--
-- Name: stock_by_warehouse trg_sync_stock_totals; Type: TRIGGER; Schema: public; Owner: lsplacona
--

CREATE TRIGGER trg_sync_stock_totals AFTER INSERT OR DELETE OR UPDATE ON public.stock_by_warehouse FOR EACH ROW EXECUTE FUNCTION public.sync_stock_totals();


--
-- Name: saleitems trg_updatestock_onsale; Type: TRIGGER; Schema: public; Owner: lsplacona
--

CREATE TRIGGER trg_updatestock_onsale AFTER INSERT ON public.saleitems FOR EACH ROW EXECUTE FUNCTION public.fn_updatestock_onsale();


--
-- Name: inboundshipments trg_updatestock_onshipment; Type: TRIGGER; Schema: public; Owner: lsplacona
--

CREATE TRIGGER trg_updatestock_onshipment AFTER UPDATE OF status ON public.inboundshipments FOR EACH ROW EXECUTE FUNCTION public.fn_updatestock_onshipment();


--
-- Name: afip_config afip_config_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.afip_config
    ADD CONSTRAINT afip_config_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: approval_requests approval_requests_approver_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.approval_requests
    ADD CONSTRAINT approval_requests_approver_id_fkey FOREIGN KEY (approver_id) REFERENCES public.users(id);


--
-- Name: approval_requests approval_requests_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.approval_requests
    ADD CONSTRAINT approval_requests_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: approval_requests approval_requests_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.approval_requests
    ADD CONSTRAINT approval_requests_request_id_fkey FOREIGN KEY (request_id) REFERENCES public.quote_requests(id) ON DELETE CASCADE;


--
-- Name: articles articles_brandid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.articles
    ADD CONSTRAINT articles_brandid_fkey FOREIGN KEY (brandid) REFERENCES public.taxonomies(id);


--
-- Name: articles articles_categoryid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.articles
    ADD CONSTRAINT articles_categoryid_fkey FOREIGN KEY (categoryid) REFERENCES public.taxonomies(id);


--
-- Name: articles articles_clasificacionid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.articles
    ADD CONSTRAINT articles_clasificacionid_fkey FOREIGN KEY (clasificacionid) REFERENCES public.taxonomies(id);


--
-- Name: articles articles_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.articles
    ADD CONSTRAINT articles_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: articles articles_familyid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.articles
    ADD CONSTRAINT articles_familyid_fkey FOREIGN KEY (familyid) REFERENCES public.taxonomies(id);


--
-- Name: articles articles_grupoid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.articles
    ADD CONSTRAINT articles_grupoid_fkey FOREIGN KEY (grupoid) REFERENCES public.taxonomies(id);


--
-- Name: articles articles_ivacomprasid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.articles
    ADD CONSTRAINT articles_ivacomprasid_fkey FOREIGN KEY (ivacomprasid) REFERENCES public.taxonomies(id);


--
-- Name: articles articles_ivaventasid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.articles
    ADD CONSTRAINT articles_ivaventasid_fkey FOREIGN KEY (ivaventasid) REFERENCES public.taxonomies(id);


--
-- Name: articles articles_lineaid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.articles
    ADD CONSTRAINT articles_lineaid_fkey FOREIGN KEY (lineaid) REFERENCES public.taxonomies(id);


--
-- Name: articles articles_materialid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.articles
    ADD CONSTRAINT articles_materialid_fkey FOREIGN KEY (materialid) REFERENCES public.taxonomies(id);


--
-- Name: articles articles_paletaid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.articles
    ADD CONSTRAINT articles_paletaid_fkey FOREIGN KEY (paletaid) REFERENCES public.paletas_colores(id);


--
-- Name: articles articles_providerid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.articles
    ADD CONSTRAINT articles_providerid_fkey FOREIGN KEY (providerid) REFERENCES public.providers(id);


--
-- Name: articles articles_sizegridid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.articles
    ADD CONSTRAINT articles_sizegridid_fkey FOREIGN KEY (sizegridid) REFERENCES public.curvas_talles(id);


--
-- Name: articles articles_subfamilyid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.articles
    ADD CONSTRAINT articles_subfamilyid_fkey FOREIGN KEY (subfamilyid) REFERENCES public.taxonomies(id);


--
-- Name: articles articles_temporadaid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.articles
    ADD CONSTRAINT articles_temporadaid_fkey FOREIGN KEY (temporadaid) REFERENCES public.taxonomies(id);


--
-- Name: articles articles_tipoid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.articles
    ADD CONSTRAINT articles_tipoid_fkey FOREIGN KEY (tipoid) REFERENCES public.taxonomies(id);


--
-- Name: articles articles_unidadmedidaid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.articles
    ADD CONSTRAINT articles_unidadmedidaid_fkey FOREIGN KEY (unidadmedidaid) REFERENCES public.taxonomies(id);


--
-- Name: cajas cajas_pointsofsale_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.cajas
    ADD CONSTRAINT cajas_pointsofsale_id_fkey FOREIGN KEY (pointsofsale_id) REFERENCES public.pointsofsale(id);


--
-- Name: colors colors_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.colors
    ADD CONSTRAINT colors_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: colors colors_paletaid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.colors
    ADD CONSTRAINT colors_paletaid_fkey FOREIGN KEY (paletaid) REFERENCES public.paletas_colores(id) ON DELETE CASCADE;


--
-- Name: company_settings company_settings_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.company_settings
    ADD CONSTRAINT company_settings_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: cuentas_corrientes cuentas_corrientes_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.cuentas_corrientes
    ADD CONSTRAINT cuentas_corrientes_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: cuentas_corrientes cuentas_corrientes_movimiento_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.cuentas_corrientes
    ADD CONSTRAINT cuentas_corrientes_movimiento_id_fkey FOREIGN KEY (movimiento_id) REFERENCES public.movimientos(id);


--
-- Name: cuentas_corrientes cuentas_corrientes_sale_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.cuentas_corrientes
    ADD CONSTRAINT cuentas_corrientes_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES public.sales(id);


--
-- Name: curvas_talles curvas_talles_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.curvas_talles
    ADD CONSTRAINT curvas_talles_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: customers customers_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: customertickets customertickets_createdbyid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.customertickets
    ADD CONSTRAINT customertickets_createdbyid_fkey FOREIGN KEY (createdbyid) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: customertickets customertickets_customerid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.customertickets
    ADD CONSTRAINT customertickets_customerid_fkey FOREIGN KEY (customerid) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: customertickets customertickets_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.customertickets
    ADD CONSTRAINT customertickets_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: dailycash dailycash_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.dailycash
    ADD CONSTRAINT dailycash_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: ecommerce_settings ecommerce_settings_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.ecommerce_settings
    ADD CONSTRAINT ecommerce_settings_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id);


--
-- Name: purchases fk_empresa; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.purchases
    ADD CONSTRAINT fk_empresa FOREIGN KEY (empresa_id) REFERENCES public.empresas(id);


--
-- Name: purchaseitems fk_empresa_items; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.purchaseitems
    ADD CONSTRAINT fk_empresa_items FOREIGN KEY (empresa_id) REFERENCES public.empresas(id);


--
-- Name: ivasettlements fk_empresa_settle; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.ivasettlements
    ADD CONSTRAINT fk_empresa_settle FOREIGN KEY (empresa_id) REFERENCES public.empresas(id);


--
-- Name: labor_items fk_labor_items_empresa; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.labor_items
    ADD CONSTRAINT fk_labor_items_empresa FOREIGN KEY (empresa_id) REFERENCES public.empresas(id);


--
-- Name: labor_items fk_labor_items_provider; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.labor_items
    ADD CONSTRAINT fk_labor_items_provider FOREIGN KEY (provider_id) REFERENCES public.providers(id);


--
-- Name: labor_items fk_labor_items_sector; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.labor_items
    ADD CONSTRAINT fk_labor_items_sector FOREIGN KEY (sector_id) REFERENCES public.labor_sectors(id);


--
-- Name: labor_sectors fk_labor_sectors_empresa; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.labor_sectors
    ADD CONSTRAINT fk_labor_sectors_empresa FOREIGN KEY (empresa_id) REFERENCES public.empresas(id);


--
-- Name: recipe_labor fk_recipe_labor_empresa; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.recipe_labor
    ADD CONSTRAINT fk_recipe_labor_empresa FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: recipe_labor fk_recipe_labor_operation; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.recipe_labor
    ADD CONSTRAINT fk_recipe_labor_operation FOREIGN KEY (labor_id) REFERENCES public.labor_operations(id) ON DELETE CASCADE;


--
-- Name: recipe_labor fk_recipe_labor_recipe; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.recipe_labor
    ADD CONSTRAINT fk_recipe_labor_recipe FOREIGN KEY (recipe_id) REFERENCES public.recipes(id) ON DELETE CASCADE;


--
-- Name: inboundshipmentitems inboundshipmentitems_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.inboundshipmentitems
    ADD CONSTRAINT inboundshipmentitems_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: inboundshipmentitems inboundshipmentitems_shipmentid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.inboundshipmentitems
    ADD CONSTRAINT inboundshipmentitems_shipmentid_fkey FOREIGN KEY (shipmentid) REFERENCES public.inboundshipments(id) ON DELETE CASCADE;


--
-- Name: inboundshipmentitems inboundshipmentitems_variantid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.inboundshipmentitems
    ADD CONSTRAINT inboundshipmentitems_variantid_fkey FOREIGN KEY (variantid) REFERENCES public.variants(id);


--
-- Name: inboundshipments inboundshipments_createdby_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.inboundshipments
    ADD CONSTRAINT inboundshipments_createdby_fkey FOREIGN KEY (createdby) REFERENCES public.users(id);


--
-- Name: inboundshipments inboundshipments_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.inboundshipments
    ADD CONSTRAINT inboundshipments_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: inboundshipments inboundshipments_providerid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.inboundshipments
    ADD CONSTRAINT inboundshipments_providerid_fkey FOREIGN KEY (providerid) REFERENCES public.providers(id);


--
-- Name: inputs inputs_provider_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.inputs
    ADD CONSTRAINT inputs_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES public.providers(id) ON DELETE SET NULL;


--
-- Name: inputs inputs_warehouse_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.inputs
    ADD CONSTRAINT inputs_warehouse_id_fkey FOREIGN KEY (warehouse_id) REFERENCES public.warehouses(id);


--
-- Name: label_print_history label_print_history_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.label_print_history
    ADD CONSTRAINT label_print_history_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: labor_operations labor_operations_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.labor_operations
    ADD CONSTRAINT labor_operations_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: labor_operations labor_operations_provider_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.labor_operations
    ADD CONSTRAINT labor_operations_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES public.providers(id) ON DELETE SET NULL;


--
-- Name: labor_operations labor_operations_sector_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.labor_operations
    ADD CONSTRAINT labor_operations_sector_id_fkey FOREIGN KEY (sector_id) REFERENCES public.production_sectors(id) ON DELETE SET NULL;


--
-- Name: licence_payments licence_payments_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.licence_payments
    ADD CONSTRAINT licence_payments_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: manualremitoitems manualremitoitems_poid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.manualremitoitems
    ADD CONSTRAINT manualremitoitems_poid_fkey FOREIGN KEY (poid) REFERENCES public.purchase_orders(id);


--
-- Name: manualremitoitems manualremitoitems_remitoid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.manualremitoitems
    ADD CONSTRAINT manualremitoitems_remitoid_fkey FOREIGN KEY (remitoid) REFERENCES public.manualremitos(id) ON DELETE CASCADE;


--
-- Name: manualremitoitems manualremitoitems_variantid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.manualremitoitems
    ADD CONSTRAINT manualremitoitems_variantid_fkey FOREIGN KEY (variantid) REFERENCES public.variants(id);


--
-- Name: manualremitos manualremitos_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.manualremitos
    ADD CONSTRAINT manualremitos_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id);


--
-- Name: manualremitos manualremitos_poid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.manualremitos
    ADD CONSTRAINT manualremitos_poid_fkey FOREIGN KEY (poid) REFERENCES public.purchase_orders(id);


--
-- Name: manualremitos manualremitos_providerid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.manualremitos
    ADD CONSTRAINT manualremitos_providerid_fkey FOREIGN KEY (providerid) REFERENCES public.providers(id);


--
-- Name: medios_pago medios_pago_caja_destino_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.medios_pago
    ADD CONSTRAINT medios_pago_caja_destino_id_fkey FOREIGN KEY (caja_destino_id) REFERENCES public.cajas(id);


--
-- Name: medios_pago medios_pago_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.medios_pago
    ADD CONSTRAINT medios_pago_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: movimientos movimientos_caja_destino_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.movimientos
    ADD CONSTRAINT movimientos_caja_destino_id_fkey FOREIGN KEY (caja_destino_id) REFERENCES public.cajas(id);


--
-- Name: movimientos movimientos_caja_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.movimientos
    ADD CONSTRAINT movimientos_caja_id_fkey FOREIGN KEY (caja_id) REFERENCES public.cajas(id);


--
-- Name: movimientos movimientos_categoria_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.movimientos
    ADD CONSTRAINT movimientos_categoria_id_fkey FOREIGN KEY (categoria_id) REFERENCES public.centros_costo(id);


--
-- Name: movimientos movimientos_pointsofsale_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.movimientos
    ADD CONSTRAINT movimientos_pointsofsale_id_fkey FOREIGN KEY (pointsofsale_id) REFERENCES public.pointsofsale(id);


--
-- Name: paletas_colores paletas_colores_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.paletas_colores
    ADD CONSTRAINT paletas_colores_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: payment_orders payment_orders_provider_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.payment_orders
    ADD CONSTRAINT payment_orders_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES public.providers(id);


--
-- Name: payments payments_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: payments payments_saleid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_saleid_fkey FOREIGN KEY (saleid) REFERENCES public.sales(id);


--
-- Name: pointsofsale pointsofsale_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.pointsofsale
    ADD CONSTRAINT pointsofsale_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: pricehistory pricehistory_articleid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.pricehistory
    ADD CONSTRAINT pricehistory_articleid_fkey FOREIGN KEY (articleid) REFERENCES public.articles(id);


--
-- Name: pricehistory pricehistory_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.pricehistory
    ADD CONSTRAINT pricehistory_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: pricelists pricelists_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.pricelists
    ADD CONSTRAINT pricelists_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: prices prices_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.prices
    ADD CONSTRAINT prices_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: prices prices_inputid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.prices
    ADD CONSTRAINT prices_inputid_fkey FOREIGN KEY (inputid) REFERENCES public.inputs(id) ON DELETE SET NULL;


--
-- Name: prices prices_pricelistid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.prices
    ADD CONSTRAINT prices_pricelistid_fkey FOREIGN KEY (pricelistid) REFERENCES public.pricelists(id);


--
-- Name: prices prices_variantid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.prices
    ADD CONSTRAINT prices_variantid_fkey FOREIGN KEY (variantid) REFERENCES public.variants(id) ON DELETE CASCADE;


--
-- Name: production_order_items production_order_items_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.production_order_items
    ADD CONSTRAINT production_order_items_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.production_orders(id) ON DELETE CASCADE;


--
-- Name: production_order_items production_order_items_recipeid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.production_order_items
    ADD CONSTRAINT production_order_items_recipeid_fkey FOREIGN KEY (recipeid) REFERENCES public.recipes(id);


--
-- Name: production_orders production_orders_parent_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.production_orders
    ADD CONSTRAINT production_orders_parent_order_id_fkey FOREIGN KEY (parent_order_id) REFERENCES public.production_orders(id);


--
-- Name: production_orders production_orders_recipeid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.production_orders
    ADD CONSTRAINT production_orders_recipeid_fkey FOREIGN KEY (recipeid) REFERENCES public.recipes(id);


--
-- Name: production_orders production_orders_warehouse_dest_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.production_orders
    ADD CONSTRAINT production_orders_warehouse_dest_id_fkey FOREIGN KEY (warehouse_dest_id) REFERENCES public.warehouses(id);


--
-- Name: production_orders production_orders_warehouse_origin_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.production_orders
    ADD CONSTRAINT production_orders_warehouse_origin_id_fkey FOREIGN KEY (warehouse_origin_id) REFERENCES public.warehouses(id);


--
-- Name: production_orders production_orders_warehouse_wip_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.production_orders
    ADD CONSTRAINT production_orders_warehouse_wip_id_fkey FOREIGN KEY (warehouse_wip_id) REFERENCES public.warehouses(id);


--
-- Name: production_sectors production_sectors_default_approver_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.production_sectors
    ADD CONSTRAINT production_sectors_default_approver_id_fkey FOREIGN KEY (default_approver_id) REFERENCES public.users(id);


--
-- Name: provider_prices provider_prices_input_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.provider_prices
    ADD CONSTRAINT provider_prices_input_id_fkey FOREIGN KEY (input_id) REFERENCES public.inputs(id) ON DELETE SET NULL;


--
-- Name: providers providers_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.providers
    ADD CONSTRAINT providers_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: purchase_order_items purchase_order_items_poid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.purchase_order_items
    ADD CONSTRAINT purchase_order_items_poid_fkey FOREIGN KEY (poid) REFERENCES public.purchase_orders(id) ON DELETE CASCADE;


--
-- Name: purchase_orders purchase_orders_quote_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.purchase_orders
    ADD CONSTRAINT purchase_orders_quote_request_id_fkey FOREIGN KEY (quote_request_id) REFERENCES public.quote_requests(id);


--
-- Name: purchaseitems purchaseitems_input_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.purchaseitems
    ADD CONSTRAINT purchaseitems_input_id_fkey FOREIGN KEY (input_id) REFERENCES public.inputs(id) ON DELETE SET NULL;


--
-- Name: purchaseitems purchaseitems_purchaseid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.purchaseitems
    ADD CONSTRAINT purchaseitems_purchaseid_fkey FOREIGN KEY (purchaseid) REFERENCES public.purchases(id) ON DELETE CASCADE;


--
-- Name: purchaseitems purchaseitems_variantid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.purchaseitems
    ADD CONSTRAINT purchaseitems_variantid_fkey FOREIGN KEY (variantid) REFERENCES public.variants(id);


--
-- Name: purchases purchases_parent_purchase_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.purchases
    ADD CONSTRAINT purchases_parent_purchase_id_fkey FOREIGN KEY (parent_purchase_id) REFERENCES public.purchases(id) ON DELETE RESTRICT;


--
-- Name: purchases purchases_pricelistid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.purchases
    ADD CONSTRAINT purchases_pricelistid_fkey FOREIGN KEY (pricelistid) REFERENCES public.pricelists(id);


--
-- Name: purchases purchases_providerid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.purchases
    ADD CONSTRAINT purchases_providerid_fkey FOREIGN KEY (providerid) REFERENCES public.providers(id);


--
-- Name: purchases purchases_source_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.purchases
    ADD CONSTRAINT purchases_source_order_id_fkey FOREIGN KEY (source_order_id) REFERENCES public.purchase_orders(id);


--
-- Name: quote_details quote_details_input_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.quote_details
    ADD CONSTRAINT quote_details_input_id_fkey FOREIGN KEY (input_id) REFERENCES public.inputs(id);


--
-- Name: quote_details quote_details_provider_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.quote_details
    ADD CONSTRAINT quote_details_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES public.providers(id);


--
-- Name: quote_details quote_details_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.quote_details
    ADD CONSTRAINT quote_details_request_id_fkey FOREIGN KEY (request_id) REFERENCES public.quote_requests(id) ON DELETE CASCADE;


--
-- Name: quote_details quote_details_variant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.quote_details
    ADD CONSTRAINT quote_details_variant_id_fkey FOREIGN KEY (variant_id) REFERENCES public.variants(id);


--
-- Name: quote_item_prices quote_item_prices_detail_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.quote_item_prices
    ADD CONSTRAINT quote_item_prices_detail_id_fkey FOREIGN KEY (detail_id) REFERENCES public.quote_details(id) ON DELETE CASCADE;


--
-- Name: quote_item_prices quote_item_prices_provider_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.quote_item_prices
    ADD CONSTRAINT quote_item_prices_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES public.providers(id);


--
-- Name: quote_offers quote_offers_provider_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.quote_offers
    ADD CONSTRAINT quote_offers_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES public.providers(id);


--
-- Name: quote_offers quote_offers_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.quote_offers
    ADD CONSTRAINT quote_offers_request_id_fkey FOREIGN KEY (request_id) REFERENCES public.quote_requests(id) ON DELETE CASCADE;


--
-- Name: quote_requests quote_requests_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.quote_requests
    ADD CONSTRAINT quote_requests_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: quote_requests quote_requests_user_id_solicitante_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.quote_requests
    ADD CONSTRAINT quote_requests_user_id_solicitante_fkey FOREIGN KEY (user_id_solicitante) REFERENCES public.users(id);


--
-- Name: receipts receipts_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.receipts
    ADD CONSTRAINT receipts_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id);


--
-- Name: recipe_items recipe_items_child_recipeid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.recipe_items
    ADD CONSTRAINT recipe_items_child_recipeid_fkey FOREIGN KEY (child_recipeid) REFERENCES public.recipes(id) ON DELETE CASCADE;


--
-- Name: recipe_items recipe_items_inputid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.recipe_items
    ADD CONSTRAINT recipe_items_inputid_fkey FOREIGN KEY (inputid) REFERENCES public.inputs(id);


--
-- Name: recipe_items recipe_items_recipeid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.recipe_items
    ADD CONSTRAINT recipe_items_recipeid_fkey FOREIGN KEY (recipeid) REFERENCES public.recipes(id) ON DELETE CASCADE;


--
-- Name: recipes recipes_input_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.recipes
    ADD CONSTRAINT recipes_input_id_fkey FOREIGN KEY (input_id) REFERENCES public.inputs(id);


--
-- Name: recipes recipes_variantid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.recipes
    ADD CONSTRAINT recipes_variantid_fkey FOREIGN KEY (variantid) REFERENCES public.variants(id);


--
-- Name: roles roles_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: sale_order_items sale_order_items_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.sale_order_items
    ADD CONSTRAINT sale_order_items_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: sale_order_items sale_order_items_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.sale_order_items
    ADD CONSTRAINT sale_order_items_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.sale_orders(id) ON DELETE CASCADE;


--
-- Name: sale_order_items sale_order_items_variant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.sale_order_items
    ADD CONSTRAINT sale_order_items_variant_id_fkey FOREIGN KEY (variant_id) REFERENCES public.variants(id);


--
-- Name: sale_orders sale_orders_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.sale_orders
    ADD CONSTRAINT sale_orders_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id);


--
-- Name: sale_orders sale_orders_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.sale_orders
    ADD CONSTRAINT sale_orders_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: saleitems saleitems_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.saleitems
    ADD CONSTRAINT saleitems_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: saleitems saleitems_saleid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.saleitems
    ADD CONSTRAINT saleitems_saleid_fkey FOREIGN KEY (saleid) REFERENCES public.sales(id);


--
-- Name: saleitems saleitems_variantid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.saleitems
    ADD CONSTRAINT saleitems_variantid_fkey FOREIGN KEY (variantid) REFERENCES public.variants(id);


--
-- Name: sales sales_customerid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_customerid_fkey FOREIGN KEY (customerid) REFERENCES public.customers(id);


--
-- Name: sales sales_dailycashid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_dailycashid_fkey FOREIGN KEY (dailycashid) REFERENCES public.dailycash(id);


--
-- Name: sales sales_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: sales sales_parent_sale_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_parent_sale_id_fkey FOREIGN KEY (parent_sale_id) REFERENCES public.sales(id);


--
-- Name: sales sales_salespersonid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_salespersonid_fkey FOREIGN KEY (salespersonid) REFERENCES public.salespersons(id);


--
-- Name: salespersons salespersons_defaultptovtaid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.salespersons
    ADD CONSTRAINT salespersons_defaultptovtaid_fkey FOREIGN KEY (defaultptovtaid) REFERENCES public.pointsofsale(id) ON DELETE SET NULL;


--
-- Name: salespersons salespersons_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.salespersons
    ADD CONSTRAINT salespersons_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: sizes sizes_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.sizes
    ADD CONSTRAINT sizes_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: sizes sizes_gridid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.sizes
    ADD CONSTRAINT sizes_gridid_fkey FOREIGN KEY (gridid) REFERENCES public.curvas_talles(id) ON DELETE CASCADE;


--
-- Name: stock_by_warehouse stock_by_warehouse_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.stock_by_warehouse
    ADD CONSTRAINT stock_by_warehouse_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: stock_by_warehouse stock_by_warehouse_input_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.stock_by_warehouse
    ADD CONSTRAINT stock_by_warehouse_input_id_fkey FOREIGN KEY (input_id) REFERENCES public.inputs(id) ON DELETE CASCADE;


--
-- Name: stock_by_warehouse stock_by_warehouse_variant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.stock_by_warehouse
    ADD CONSTRAINT stock_by_warehouse_variant_id_fkey FOREIGN KEY (variant_id) REFERENCES public.variants(id) ON DELETE CASCADE;


--
-- Name: stock_by_warehouse stock_by_warehouse_warehouse_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.stock_by_warehouse
    ADD CONSTRAINT stock_by_warehouse_warehouse_id_fkey FOREIGN KEY (warehouse_id) REFERENCES public.warehouses(id) ON DELETE CASCADE;


--
-- Name: stock_reservations stock_reservations_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.stock_reservations
    ADD CONSTRAINT stock_reservations_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: stock_reservations stock_reservations_input_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.stock_reservations
    ADD CONSTRAINT stock_reservations_input_id_fkey FOREIGN KEY (input_id) REFERENCES public.inputs(id) ON DELETE CASCADE;


--
-- Name: stock_reservations stock_reservations_variant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.stock_reservations
    ADD CONSTRAINT stock_reservations_variant_id_fkey FOREIGN KEY (variant_id) REFERENCES public.variants(id) ON DELETE CASCADE;


--
-- Name: taxonomies taxonomies_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.taxonomies
    ADD CONSTRAINT taxonomies_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: taxonomies taxonomies_parentid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.taxonomies
    ADD CONSTRAINT taxonomies_parentid_fkey FOREIGN KEY (parentid) REFERENCES public.taxonomies(id);


--
-- Name: user_devices user_devices_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.user_devices
    ADD CONSTRAINT user_devices_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: users users_default_caja_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_default_caja_id_fkey FOREIGN KEY (default_caja_id) REFERENCES public.cajas(id);


--
-- Name: users users_default_sector_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_default_sector_id_fkey FOREIGN KEY (default_sector_id) REFERENCES public.production_sectors(id);


--
-- Name: users users_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE SET NULL;


--
-- Name: users users_pointsofsale_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pointsofsale_id_fkey FOREIGN KEY (pointsofsale_id) REFERENCES public.pointsofsale(id);


--
-- Name: users users_roleid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_roleid_fkey FOREIGN KEY (roleid) REFERENCES public.roles(id) ON DELETE SET NULL;


--
-- Name: users users_salespersonid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_salespersonid_fkey FOREIGN KEY (salespersonid) REFERENCES public.salespersons(id) ON DELETE SET NULL;


--
-- Name: variants variants_articleid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.variants
    ADD CONSTRAINT variants_articleid_fkey FOREIGN KEY (articleid) REFERENCES public.articles(id) ON DELETE CASCADE;


--
-- Name: variants variants_colorid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.variants
    ADD CONSTRAINT variants_colorid_fkey FOREIGN KEY (colorid) REFERENCES public.colors(id);


--
-- Name: variants variants_empresa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.variants
    ADD CONSTRAINT variants_empresa_id_fkey FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE CASCADE;


--
-- Name: variants variants_sizeid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lsplacona
--

ALTER TABLE ONLY public.variants
    ADD CONSTRAINT variants_sizeid_fkey FOREIGN KEY (sizeid) REFERENCES public.sizes(id);


--
-- PostgreSQL database dump complete
--

\unrestrict obeLUEQXN7uG8YKtgPNS7maQwmxvkX3OqXJUwthzShRpbr0EG1EF6KFLqzopWr7

