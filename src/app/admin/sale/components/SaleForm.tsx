"use client";

import React, { useEffect, useState, useMemo, useCallback } from "react";
import PageBreadcrumb from "@/components/PageBreadcrumb";
import Icon from "@/components/wrappers/Icon";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Alert,
  Button,
  Card,
  CardBody,
  CardHeader,
  Col,
  FormCheck,
  FormControl,
  FormLabel,
  FormSelect,
  OverlayTrigger,
  Row,
  Table,
  Tooltip,
  Spinner,
} from "react-bootstrap";
import Select from "react-select";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import {
  addSale,
  updateSale,
  getSaleById,
  fetchNextSaleNo,
  generateDefaultSaleNo,
  getFinancialYear,
  SaleRecord,
  SaleItem,
} from "@/redux/slices/admin/saleSlice";
import {
  fetchSaleorder,
  getSaleorderById,
  SaleorderRecord,
} from "@/redux/slices/admin/saleorderSlice";
import { fetchPartys, PartyRecord } from "@/redux/slices/admin/partySlice";
import { fetchServices, ServiceRecord } from "@/redux/slices/admin/serviceSlice";
import { fetchCategorys } from "@/redux/slices/admin/categorySlice";
import { fetchSubcategorys } from "@/redux/slices/admin/subcategorySlice";
import { fetchUnit, UnitRecord } from "@/redux/slices/admin/unitSlice";
import { fetchCurrency, CurrencyRecord } from "@/redux/slices/admin/currencySlice";
import { fetchTaxrate, TaxrateRecord } from "@/redux/slices/admin/taxrateSlice";
import SaleInvoice from "./SaleInvoice";
import SaleOrderSelectList from "./SaleOrderSelectList";
import useFinYearFilter from "@/hooks/useFinYearFilter";
import { useSettingsContext, setting as getGlobalSetting } from "@/context/useSettingsContext";
import { formatServiceDisplayLabel } from "@/utils/helpers";

interface SaleFormProps {
  mode: "add" | "edit";
  recordId?: string;
}

interface DropdownOption {
  value: string;
  label: string;
}

const formatDateForInput = (d?: string | Date | null) => {
  if (!d) return "";
  try {
    const date = new Date(d);
    if (isNaN(date.getTime())) return "";
    return date.toISOString().split("T")[0];
  } catch {
    return "";
  }
};

const SaleForm: React.FC<SaleFormProps> = ({ mode, recordId }) => {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const isEdit = mode === "edit";

  const {
    currentRecord,
    records: saleRecords,
    loading: saleLoading,
  } = useAppSelector(
    (state: any) => state.sale || { currentRecord: null, records: [], loading: false }
  );
  const { records: partyList } = useAppSelector((state: any) => state.party || { records: [] });
  const { records: serviceList } = useAppSelector((state: any) => state.service || { records: [] });
  const { records: categoryList } = useAppSelector((state: any) => state.category || { records: [] });
  const { records: subcategoryList } = useAppSelector((state: any) => state.subcategory || { records: [] });
  const { records: unitList } = useAppSelector((state: any) => state.unit || { records: [] });
  const { records: currencyList } = useAppSelector((state: any) => state.currency || { records: [] });
  const { records: taxrateList } = useAppSelector((state: any) => state.taxrate || { records: [] });

  const { selectedFinYear } = useFinYearFilter();

  const { setting } = useSettingsContext();
  const salePrefix = useMemo(() => {
    const raw =setting("prefixes.sale") ||
      "SO";
    return String(raw).replace(/\/+$/, "").trim() || "SO";
  }, [setting]);

  const effectiveAddFY = useMemo(() => {
    if (selectedFinYear && selectedFinYear !== "All") {
      return selectedFinYear;
    }
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem("global_fin_year");
        if (stored && stored !== "All" && stored.trim()) {
          return stored.trim();
        }
      } catch (e) {
        // ignore
      }
    }
    return getFinancialYear();
  }, [selectedFinYear]);

  const [formData, setFormData] = useState<SaleRecord>(() => {
    const today = new Date().toISOString().split("T")[0];
    let initialFY = getFinancialYear(today);
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem("global_fin_year");
        if (stored && stored !== "All" && stored.trim()) {
          initialFY = stored.trim();
        }
      } catch (e) {
        // ignore
      }
    }
    const initialPrefix =
      typeof window !== "undefined"
        ? String(
            getGlobalSetting("prefixes.sale") ||
              "SI"
          )
            .replace(/\/+$/, "")
            .trim() || "SI"
        : "SI";

    return {
      id: recordId || "",
      sale_no: mode === "add" ? generateDefaultSaleNo([], today, initialFY, initialPrefix) : "",
      saleorder_id: null,
      fin_year: initialFY,
      customer_id: "",
      currency_id: "",
      tax_type: "GST",
      tax_percentage: 0,
      invoice_date: today,
      total_amount: 0,
      discount_type: "fixed",
      discount: 0,
      discount_amount: 0,
      tax_amount: 0,
      round_off: 0,
      final_amount: 0,
      remarks: "",
      isActive: true,
      sync_so_invoice_date: false,
    };
  });

  const [items, setItems] = useState<SaleItem[]>([
    {
      service_id: "",
      unit_id: "",
      quantity: 1,
      rate: 0,
      discount: 0,
      total: 0,
    },
  ]);

  const [saved, setSaved] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);

  // Sale Order selection state (for prepopulating in Add mode)
  const [selectedSo, setSelectedSo] = useState<SaleorderRecord | null>(null);
  const [loadingSoId, setLoadingSoId] = useState<string | null>(null);
  const [showSoSelector, setShowSoSelector] = useState<boolean>(() => !isEdit);
  const [loadingInitialSo, setLoadingInitialSo] = useState<boolean>(false);
  const invoiceDateDirtyRef = React.useRef<boolean>(false);

  // Fetch dependencies
  useEffect(() => {
    if (partyList.length === 0) dispatch(fetchPartys());
    if (serviceList.length === 0) dispatch(fetchServices());
    if (categoryList.length === 0) dispatch(fetchCategorys());
    if (subcategoryList.length === 0) dispatch(fetchSubcategorys());
    if (unitList.length === 0) dispatch(fetchUnit());
    if (currencyList.length === 0) dispatch(fetchCurrency());
    if (taxrateList.length === 0) dispatch(fetchTaxrate());
  }, [
    dispatch,
    partyList.length,
    serviceList.length,
    categoryList.length,
    subcategoryList.length,
    unitList.length,
    currencyList.length,
    taxrateList.length,
  ]);

  // Edit mode: fetch sale by ID; Add mode: set/fetch next sale_no
  useEffect(() => {
    if (isEdit && recordId) {
      dispatch(getSaleById(recordId));
    } else if (!isEdit) {
      const invDate = formData.invoice_date || new Date().toISOString().split("T")[0];
      const fy = effectiveAddFY;

      const defaultNo = generateDefaultSaleNo(saleRecords, invDate, fy, salePrefix);
      setFormData((prev) => ({
        ...prev,
        fin_year: fy,
        sale_no:
          prev.sale_no && prev.sale_no.startsWith(`${salePrefix}/`) ? prev.sale_no : defaultNo,
      }));

      dispatch(fetchNextSaleNo({ invoiceDate: invDate, finYear: fy, prefix: salePrefix }))
        .unwrap()
        .then((serverNo) => {
          if (serverNo) {
            setFormData((prev) => ({
              ...prev,
              sale_no: serverNo,
            }));
          }
        })
        .catch(() => {});
    }
  }, [isEdit, recordId, dispatch, saleRecords.length, effectiveAddFY, salePrefix]);

  // Load record data into form in edit mode
  useEffect(() => {
    if (isEdit && currentRecord && (currentRecord.id === recordId || currentRecord._id === recordId)) {
      let initialCustomerId = "";
      if (typeof currentRecord.customer_id === "object" && currentRecord.customer_id) {
        initialCustomerId = currentRecord.customer_id.id || currentRecord.customer_id._id || "";
      } else if (typeof currentRecord.customer_id === "string") {
        initialCustomerId = currentRecord.customer_id;
      }

      let initialCurrencyId = "";
      if (typeof currentRecord.currency_id === "object" && currentRecord.currency_id) {
        initialCurrencyId = currentRecord.currency_id.id || currentRecord.currency_id._id || "";
      } else if (typeof currentRecord.currency_id === "string") {
        initialCurrencyId = currentRecord.currency_id;
      }

      let initialSaleorderId: any = null;
      if (typeof currentRecord.saleorder_id === "object" && currentRecord.saleorder_id) {
        initialSaleorderId = currentRecord.saleorder_id.id || currentRecord.saleorder_id._id || "";
      } else if (typeof currentRecord.saleorder_id === "string") {
        initialSaleorderId = currentRecord.saleorder_id;
      }

      const invDate =
        formatDateForInput(currentRecord.invoice_date) || new Date().toISOString().split("T")[0];
      const fy = currentRecord.fin_year || getFinancialYear(invDate);

      let taxPct = Number(currentRecord.tax_percentage) || 0;
      if (!taxPct && currentRecord.tax_amount && currentRecord.total_amount) {
        const taxable = Math.max(
          0,
          Number(currentRecord.total_amount) - Number(currentRecord.discount_amount || 0)
        );
        if (taxable > 0) {
          taxPct = Number(((Number(currentRecord.tax_amount) / taxable) * 100).toFixed(2));
        }
      }

      invoiceDateDirtyRef.current = false;

      setFormData({
        id: currentRecord.id || currentRecord._id || recordId,
        _id: currentRecord._id || currentRecord.id || recordId,
        sale_no: currentRecord.sale_no || "",
        saleorder_id: initialSaleorderId,
        fin_year: fy,
        customer_id: initialCustomerId,
        currency_id: initialCurrencyId,
        tax_type: currentRecord.tax_type || "GST",
        tax_percentage: taxPct,
        invoice_date: invDate,
        total_amount: Number(currentRecord.total_amount) || 0,
        discount_type: currentRecord.discount_type || "fixed",
        discount: Number(currentRecord.discount) || 0,
        discount_amount: Number(currentRecord.discount_amount) || 0,
        tax_amount: Number(currentRecord.tax_amount) || 0,
        round_off: Number(currentRecord.round_off) || 0,
        final_amount: Number(currentRecord.final_amount) || 0,
        remarks: currentRecord.remarks || "",
        isActive: currentRecord.isActive !== undefined ? currentRecord.isActive : true,
      });

      const loadedItems = currentRecord.items || currentRecord.sale_details || [];
      if (Array.isArray(loadedItems) && loadedItems.length > 0) {
        setItems(
          loadedItems.map((item: any) => ({
            id: item.id || item._id,
            _id: item._id || item.id,
            service_id:
              typeof item.service_id === "object" && item.service_id
                ? item.service_id.id || item.service_id._id || ""
                : item.service_id || "",
            unit_id:
              typeof item.unit_id === "object" && item.unit_id
                ? item.unit_id.id || item.unit_id._id || ""
                : item.unit_id || "",
            quantity: Number(item.quantity) || 1,
            rate: Number(item.rate) || 0,
            discount: Number(item.discount) || 0,
            total: Number(item.total) || 0,
          }))
        );
      }
    }
  }, [isEdit, currentRecord, recordId]);

  // Customer options (from Party module)
  const customerOptions: DropdownOption[] = useMemo(() => {
    return partyList
      .filter((p: PartyRecord) => {
        const type = (p.partyType || "").toLowerCase();
        return type === "customer" || type === "both" || !type;
      })
      .map((p: PartyRecord) => {
        const phone = p.phone ? ` (${p.phone})` : "";
        return {
          value: String(p.id || p._id || ""),
          label: `${p.name || "Unnamed Party"}${phone}`,
        };
      });
  }, [partyList]);

  const selectedCustomerId = useMemo(() => {
    if (!formData.customer_id) return "";
    if (typeof formData.customer_id === "object") {
      return String((formData.customer_id as any)._id || (formData.customer_id as any).id || "");
    }
    return String(formData.customer_id);
  }, [formData.customer_id]);

  const selectedCustomerOption = useMemo(() => {
    if (!selectedCustomerId) return null;
    const match = customerOptions.find((v) => v.value === selectedCustomerId);
    if (match) return match;
    const rawMatch = partyList.find((p: any) => String(p.id || p._id) === selectedCustomerId);
    if (rawMatch) return { value: selectedCustomerId, label: rawMatch.name };
    const soCustomer = selectedSo?.customer_id;
    if (
      typeof soCustomer === "object" &&
      soCustomer &&
      String((soCustomer as any).id || (soCustomer as any)._id || "") === selectedCustomerId
    ) {
      return { value: selectedCustomerId, label: (soCustomer as any).name || "Selected Customer" };
    }
    return { value: selectedCustomerId, label: "Selected Customer" };
  }, [selectedCustomerId, customerOptions, partyList, selectedSo]);

  const selectedCustomerRecord = useMemo(() => {
    if (!selectedCustomerId) return null;
    const partyMatch = partyList.find((p: any) => String(p.id || p._id) === selectedCustomerId);
    if (partyMatch) return partyMatch;
    const soCustomer = selectedSo?.customer_id;
    if (
      typeof soCustomer === "object" &&
      soCustomer &&
      String((soCustomer as any).id || (soCustomer as any)._id || "") === selectedCustomerId
    ) {
      return soCustomer as any;
    }
    return null;
  }, [selectedCustomerId, partyList, selectedSo]);

  // Currency options
  const currencyOptions: DropdownOption[] = useMemo(() => {
    return currencyList
      .filter((c: CurrencyRecord) => c.isActive !== false)
      .map((c: CurrencyRecord) => {
        const code = c.code ? ` (${c.code})` : "";
        const sym = c.symbol ? ` ${c.symbol}` : "";
        return {
          value: String(c.id || c._id || ""),
          label: `${c.name || "Currency"}${code}${sym}`,
        };
      });
  }, [currencyList]);

  const selectedCurrencyId = useMemo(() => {
    if (!formData.currency_id) return "";
    if (typeof formData.currency_id === "object") {
      return String((formData.currency_id as any)._id || (formData.currency_id as any).id || "");
    }
    return String(formData.currency_id);
  }, [formData.currency_id]);

  const selectedCurrencyOption = useMemo(() => {
    if (!selectedCurrencyId) return null;
    const match = currencyOptions.find((c) => c.value === selectedCurrencyId);
    if (match) return match;
    const rawMatch = currencyList.find((c: any) => String(c.id || c._id) === selectedCurrencyId);
    if (rawMatch) return { value: selectedCurrencyId, label: rawMatch.name || "Selected Currency" };
    const soCurrency = selectedSo?.currency_id;
    if (
      typeof soCurrency === "object" &&
      soCurrency &&
      String((soCurrency as any).id || (soCurrency as any)._id || "") === selectedCurrencyId
    ) {
      return {
        value: selectedCurrencyId,
        label: (soCurrency as any).name || (soCurrency as any).code || "Selected Currency",
      };
    }
    return null;
  }, [selectedCurrencyId, currencyOptions, currencyList, selectedSo]);

  const currentCurrencyRecord = useMemo(() => {
    if (!selectedCurrencyId) return null;
    const match = currencyList.find((c: any) => String(c.id || c._id) === selectedCurrencyId);
    if (match) return match;
    const soCurrency = selectedSo?.currency_id;
    if (
      typeof soCurrency === "object" &&
      soCurrency &&
      String((soCurrency as any).id || (soCurrency as any)._id || "") === selectedCurrencyId
    ) {
      return soCurrency as any;
    }
    return null;
  }, [selectedCurrencyId, currencyList, selectedSo]);

  const currencySymbol = useMemo(() => {
    if (currentCurrencyRecord?.symbol) return currentCurrencyRecord.symbol;
    if (currentCurrencyRecord?.code) return currentCurrencyRecord.code;
    return "₹";
  }, [currentCurrencyRecord]);

  // Handle customer change: auto-set Currency, Tax Type, Tax Rate
  const handleCustomerChange = (customerId: string) => {
    if (!customerId) {
      handleFieldChange("customer_id", "");
      return;
    }

    const customer = partyList.find((p: any) => String(p.id || p._id) === String(customerId));
    let newCurrencyId = formData.currency_id || "";
    let newTaxType = formData.tax_type || "GST";
    let newTaxPct = Number(formData.tax_percentage) || 0;

    if (customer) {
      if (customer.currency_id) {
        if (typeof customer.currency_id === "object") {
          newCurrencyId = String(customer.currency_id.id || customer.currency_id._id || "");
        } else {
          newCurrencyId = String(customer.currency_id);
        }
      }

      const cTax = (customer.taxType || customer.tax_type || "").toUpperCase();
      newTaxType = cTax === "VAT" ? "VAT" : "GST";

      const defaultTax = (taxrateList || []).find(
        (t: any) =>
          t.isActive !== false &&
          (t.taxType || "GST").toUpperCase() === newTaxType &&
          t.isDefault &&
          t.rate !== undefined
      );

      if (defaultTax) {
        newTaxPct = Number(defaultTax.rate);
      } else {
        newTaxPct = newTaxType === "VAT" ? 5 : 18;
      }
    }

    setFormData((prev) => ({
      ...prev,
      customer_id: customerId,
      currency_id: newCurrencyId || prev.currency_id || "",
      tax_type: newTaxType,
      tax_percentage: newTaxPct,
    }));

    if (validationErrors.customer_id) {
      setValidationErrors((prev) => ({ ...prev, customer_id: "" }));
    }
  };

  // Service options
  const serviceOptions: DropdownOption[] = useMemo(() => {
    return serviceList
      .filter((s: ServiceRecord) => s.isActive !== false)
      .map((s: ServiceRecord) => ({
        value: String(s.id || s._id || ""),
        label: formatServiceDisplayLabel(
          s,
          serviceList,
          categoryList,
          subcategoryList,
          s.name || "Unnamed Service"
        ),
      }));
  }, [serviceList, categoryList, subcategoryList]);

  // Unit options
  const unitOptions: DropdownOption[] = useMemo(() => {
    return unitList
      .filter((u: UnitRecord) => u.isActive !== false)
      .map((u: UnitRecord) => ({
        value: String(u.id || u._id || ""),
        label: u.name || "Unit",
      }));
  }, [unitList]);

  const currentTaxType = useMemo(() => {
    return (formData.tax_type || "GST").toUpperCase();
  }, [formData.tax_type]);

  const taxSlabs: number[] = useMemo(() => {
    const activeRates = (taxrateList || [])
      .filter(
        (r: TaxrateRecord) =>
          r.isActive !== false &&
          (r.taxType || "GST").toUpperCase() === currentTaxType &&
          r.rate !== undefined &&
          r.rate !== null
      )
      .map((r: TaxrateRecord) => Number(r.rate));

    if (activeRates.length > 0) {
      return Array.from(new Set<number>(activeRates)).sort((a: number, b: number) => a - b);
    }
    return currentTaxType === "VAT" ? [0, 5, 10, 12, 15] : [0, 5, 12, 18, 28];
  }, [currentTaxType, taxrateList]);

  const handleAddItem = useCallback(() => {
    setItems((prev) => [
      ...prev,
      {
        service_id: "",
        unit_id: "",
        quantity: 1,
        rate: 0,
        discount: 0,
        total: 0,
      },
    ]);
  }, []);

  const handleRemoveItem = useCallback((indexToRemove: number) => {
    setItems((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((_, idx) => idx !== indexToRemove);
    });
  }, []);

  const handleItemChange = (index: number, field: keyof SaleItem, value: any) => {
    setItems((prev) => {
      const updated = [...prev];
      const current = { ...updated[index], [field]: value };

      if (field === "service_id" && value) {
        const matchSvc: any = serviceList.find(
          (s: any) => String(s.id || s._id) === String(value)
        );
        if (matchSvc) {
          if (matchSvc.unit_id && !current.unit_id) {
            const unitVal =
              typeof matchSvc.unit_id === "object"
                ? matchSvc.unit_id.id || matchSvc.unit_id._id
                : matchSvc.unit_id;
            current.unit_id = String(unitVal);
          }
          if (matchSvc.price !== undefined && (!current.rate || current.rate === 0)) {
            current.rate = Number(matchSvc.price) || 0;
          }
        }
      }

      const qty = Number(current.quantity) || 0;
      const rate = Number(current.rate) || 0;
      const disc = Number(current.discount) || 0;
      const subtotal = qty * rate;
      const rowTotal = Math.max(0, subtotal - disc);
      current.total = Number(rowTotal.toFixed(2));

      updated[index] = current;
      return updated;
    });

    const fieldKey = `item_${String(field)}_${index}`;
    if (validationErrors[fieldKey]) {
      setValidationErrors((prev) => ({ ...prev, [fieldKey]: "" }));
    }
    if (validationErrors.items) {
      setValidationErrors((prev) => ({ ...prev, items: "" }));
    }
  };

  useEffect(() => {
    const totalAmount = items.reduce((sum, item) => sum + (Number(item.total) || 0), 0);
    const subTotal = Number(totalAmount.toFixed(2));

    const discInput = Number(formData.discount) || 0;
    let discAmount = 0;
    if (formData.discount_type === "percentage") {
      discAmount = Number(((subTotal * discInput) / 100).toFixed(2));
    } else {
      discAmount = Math.min(discInput, subTotal);
    }
    discAmount = Number(discAmount.toFixed(2));

    const taxableAmount = Math.max(0, subTotal - discAmount);
    const taxPct = Number(formData.tax_percentage) || 0;
    const taxAmount = Number(((taxableAmount * taxPct) / 100).toFixed(2));

    const netBeforeRound = taxableAmount + taxAmount;
    const roundOff = Number(Number(formData.round_off || 0).toFixed(2));
    const finalAmount = Number(Math.max(0, netBeforeRound + roundOff).toFixed(2));

    setFormData((prev) => ({
      ...prev,
      total_amount: subTotal,
      discount_amount: discAmount,
      tax_amount: taxAmount,
      final_amount: finalAmount,
    }));
  }, [items, formData.discount, formData.discount_type, formData.tax_percentage, formData.round_off]);

  const handleAutoRoundOff = () => {
    const subTotal = formData.total_amount || 0;
    const discAmount = formData.discount_amount || 0;
    const taxAmount = formData.tax_amount || 0;
    const net = subTotal - discAmount + taxAmount;
    const rounded = Math.round(net);
    const diff = Number((rounded - net).toFixed(2));
    setFormData((prev) => ({
      ...prev,
      round_off: diff,
    }));
  };

  const handleFieldChange = (field: keyof SaleRecord, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    const fieldKey = String(field);
    if (validationErrors[fieldKey]) {
      setValidationErrors((prev) => ({ ...prev, [fieldKey]: "" }));
    }
  };

  const selectedSaleorderId = useMemo(() => {
    if (!formData.saleorder_id) return "";
    if (typeof formData.saleorder_id === "object") {
      return String(
        (formData.saleorder_id as any)._id || (formData.saleorder_id as any).id || ""
      );
    }
    return String(formData.saleorder_id);
  }, [formData.saleorder_id]);

  const linkedSoNo = useMemo(() => {
    if (selectedSo) {
      return selectedSo.sale_order_no || selectedSo.sale_no || "";
    }
    if (
      isEdit &&
      currentRecord?.saleorder_id &&
      typeof currentRecord.saleorder_id === "object"
    ) {
      return (
        (currentRecord.saleorder_id as any).sale_order_no ||
        (currentRecord.saleorder_id as any).sale_no ||
        ""
      );
    }
    return "";
  }, [selectedSo, isEdit, currentRecord]);

  const handleInvoiceDateChange = (dateVal: string) => {
    invoiceDateDirtyRef.current = true;
    const dateFY = getFinancialYear(dateVal || new Date());
    const effectiveFY = selectedFinYear && selectedFinYear !== "All" ? selectedFinYear : dateFY;
    setFormData((prev) => {
      const updated = {
        ...prev,
        invoice_date: dateVal,
        fin_year: effectiveFY,
      };
      if (!isEdit) {
        if (!prev.sale_no || prev.sale_no.startsWith(`${salePrefix}/`)) {
          updated.sale_no = generateDefaultSaleNo(saleRecords, dateVal, effectiveFY, salePrefix);
        }
      }
      return updated;
    });

    if (validationErrors.invoice_date) {
      setValidationErrors((prev) => ({ ...prev, invoice_date: "" }));
    }

    if (!isEdit && dateVal) {
      dispatch(fetchNextSaleNo({ invoiceDate: dateVal, finYear: effectiveFY, prefix: salePrefix }))
        .unwrap()
        .then((serverNo) => {
          if (serverNo) {
            setFormData((prev) => ({ ...prev, sale_no: serverNo }));
          }
        })
        .catch(() => {});
    }
  };

  const handleSelectSaleOrder = useCallback(
    async (order: SaleorderRecord, skipFetch = false) => {
      const soId = order.id || order._id;
      if (!soId) return;

      setLoadingSoId(String(soId));
      setErrorMessage("");

      try {
        let targetSo: SaleorderRecord = order;
        const hasLoadedItems =
          (order.items && order.items.length > 0) ||
          (order.saleorder_details && order.saleorder_details.length > 0) ||
          (order.sale_details && order.sale_details.length > 0);

        if (!hasLoadedItems || !order.customer_id || typeof order.customer_id !== "object") {
          const fetched = await dispatch(getSaleorderById(String(soId))).unwrap();
          if (fetched) {
            targetSo = fetched;
          }
        }

        let cId = "";
        if (targetSo.customer_id) {
          if (typeof targetSo.customer_id === "object") {
            cId = String(
              (targetSo.customer_id as any).id || (targetSo.customer_id as any)._id || ""
            );
          } else {
            cId = String(targetSo.customer_id);
          }
        }

        let currId = "";
        if (targetSo.currency_id) {
          if (typeof targetSo.currency_id === "object") {
            currId = String(
              (targetSo.currency_id as any).id || (targetSo.currency_id as any)._id || ""
            );
          } else {
            currId = String(targetSo.currency_id);
          }
        }

        const taxType = targetSo.tax_type || "GST";
        let taxPct = Number(targetSo.tax_percentage) || 0;
        if (!taxPct && targetSo.tax_amount && targetSo.total_amount) {
          const taxable = Math.max(
            0,
            Number(targetSo.total_amount) - Number(targetSo.discount_amount || 0)
          );
          if (taxable > 0) {
            taxPct = Number(((Number(targetSo.tax_amount) / taxable) * 100).toFixed(2));
          }
        }

        const orderItems =
          targetSo.items || targetSo.saleorder_details || targetSo.sale_details || [];
        if (Array.isArray(orderItems) && orderItems.length > 0) {
          setItems(
            orderItems.map((item: any) => ({
              id: item.id || item._id,
              _id: item._id || item.id,
              service_id:
                typeof item.service_id === "object" && item.service_id
                  ? item.service_id.id || item.service_id._id || ""
                  : item.service_id || "",
              unit_id:
                typeof item.unit_id === "object" && item.unit_id
                  ? item.unit_id.id || item.unit_id._id || ""
                  : item.unit_id || "",
              quantity: Number(item.quantity) || 1,
              rate: Number(item.rate) || 0,
              discount: Number(item.discount) || 0,
              total: Number(item.total) || 0,
            }))
          );
        } else {
          setItems([
            {
              service_id: "",
              unit_id: "",
              quantity: 1,
              rate: 0,
              discount: 0,
              total: 0,
            },
          ]);
        }

        invoiceDateDirtyRef.current = false;
        setFormData((prev) => ({
          ...prev,
          saleorder_id: String(soId),
          customer_id: cId,
          currency_id: currId || "",
          tax_type: taxType,
          tax_percentage: taxPct,
          discount_type: targetSo.discount_type || "fixed",
          discount: Number(targetSo.discount) || 0,
          round_off: Number(targetSo.round_off) || 0,
          total_amount: Number(targetSo.total_amount) || 0,
          discount_amount: Number(targetSo.discount_amount) || 0,
          tax_amount: Number(targetSo.tax_amount) || 0,
          final_amount: Number(targetSo.final_amount) || 0,
          remarks: targetSo.remarks || "",
          isActive: targetSo.isActive !== undefined ? targetSo.isActive : true,
        }));

        setSelectedSo(targetSo);
        setValidationErrors({});
        setShowSoSelector(false);

        if (typeof window !== "undefined") {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      } catch (err: any) {
        console.error("Failed to load Sale Order details:", err);
        setErrorMessage(
          err?.message ||
            (typeof err === "string" ? err : "Failed to load selected sale order details.")
        );
      } finally {
        setLoadingSoId(null);
      }
    },
    [dispatch]
  );

  const handleClearPrepopulatedSo = () => {
    setSelectedSo(null);
    setValidationErrors({});
    invoiceDateDirtyRef.current = false;
    setFormData((prev) => ({
      ...prev,
      saleorder_id: null,
      customer_id: "",
      currency_id: "",
      tax_type: "GST",
      tax_percentage: 0,
      total_amount: 0,
      discount_type: "fixed",
      discount: 0,
      discount_amount: 0,
      tax_amount: 0,
      round_off: 0,
      final_amount: 0,
      remarks: "",
      isActive: true,
    }));
    setItems([
      {
        service_id: "",
        unit_id: "",
        quantity: 1,
        rate: 0,
        discount: 0,
        total: 0,
      },
    ]);
  };

  const initialSoLoadedRef = React.useRef(false);

  // Auto-load Sale Order if ?soId=... is passed in query string
  useEffect(() => {
    if (!isEdit && !initialSoLoadedRef.current && typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const qSoId =
        urlParams.get("soId") || urlParams.get("so_id") || urlParams.get("saleorder_id");
      if (qSoId) {
        initialSoLoadedRef.current = true;
        Promise.resolve().then(() => {
          setShowSoSelector(false);
          setLoadingInitialSo(true);
          dispatch(getSaleorderById(qSoId))
            .unwrap()
            .then((res) => {
              if (res) {
                return handleSelectSaleOrder(res, true);
              }
            })
            .catch((err: unknown) => {
              const msg =
                typeof err === "string"
                  ? err
                  : err && typeof err === "object" && "message" in err
                  ? String((err as { message?: unknown }).message)
                  : "Failed to load selected sale order.";
              setErrorMessage(msg);
              setShowSoSelector(true);
            })
            .finally(() => {
              setLoadingInitialSo(false);
            });
        });
      }
    }
  }, [isEdit, dispatch, handleSelectSaleOrder]);

  const selectStyles = {
    menuPortal: (base: any) => ({ ...base, zIndex: 9999 }),
    control: (base: any, state: any) => ({
      ...base,
      minHeight: "38px",
      height: "auto",
      borderColor: state.isFocused ? "#86b7fe" : "#dee2e6",
      boxShadow: state.isFocused ? "0 0 0 0.25rem rgba(13, 110, 253, 0.25)" : "none",
    }),
    singleValue: (base: any) => ({
      ...base,
      whiteSpace: "normal",
      wordBreak: "break-word",
      lineHeight: 1.3,
    }),
    option: (base: any) => ({
      ...base,
      whiteSpace: "normal",
      wordBreak: "break-word",
    }),
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};

    if (!formData.sale_no?.trim()) {
      errors.sale_no = "Sale invoice number is required";
    }

    if (!selectedCustomerId) {
      errors.customer_id = "Customer is required";
    }

    if (!formData.invoice_date) {
      errors.invoice_date = "Invoice date is required";
    }

    // Validate Items
    if (!items || items.length === 0) {
      errors.items = "Please add at least one item";
    } else {
      let hasItemError = false;
      items.forEach((item, idx) => {
        const sId =
          typeof item.service_id === "object"
            ? (item.service_id as any)._id || (item.service_id as any).id
            : item.service_id;
        const uId =
          typeof item.unit_id === "object"
            ? (item.unit_id as any)._id || (item.unit_id as any).id
            : item.unit_id;
        if (!sId) {
          errors[`item_service_${idx}`] = "Service is required";
          hasItemError = true;
        }
        if (!uId) {
          errors[`item_unit_${idx}`] = "Unit is required";
          hasItemError = true;
        }
        if (!item.quantity || Number(item.quantity) <= 0) {
          errors[`item_qty_${idx}`] = "Qty > 0";
          hasItemError = true;
        }
      });
      if (hasItemError) {
        errors.items = "Please fill all required item details";
      }
    }

    if (Object.keys(errors).length > 0) {
      setValidationErrors(errors);
      setErrorMessage("");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    setValidationErrors({});
    setErrorMessage("");
    setSubmitting(true);

    try {
      const payload: SaleRecord = {
        sale_no: formData.sale_no?.trim(),
        saleorder_id: selectedSaleorderId || null,
        fin_year: formData.fin_year?.trim() || getFinancialYear(formData.invoice_date),
        customer_id: selectedCustomerId,
        currency_id: selectedCurrencyId || null,
        tax_type: formData.tax_type || "GST",
        tax_percentage: Number(formData.tax_percentage) || 0,
        invoice_date: formData.invoice_date,
        total_amount: Number(formData.total_amount) || 0,
        discount_type: formData.discount_type || "fixed",
        discount: Number(formData.discount) || 0,
        discount_amount: Number(formData.discount_amount) || 0,
        tax_amount: Number(formData.tax_amount) || 0,
        round_off: Number(formData.round_off) || 0,
        final_amount: Number(formData.final_amount) || 0,
        remarks: formData.remarks?.trim() || "",
        isActive: formData.isActive !== undefined ? formData.isActive : true,
        items: items.map((it) => ({
          service_id:
            typeof it.service_id === "object"
              ? (it.service_id as any)._id || (it.service_id as any).id
              : it.service_id,
          unit_id:
            typeof it.unit_id === "object"
              ? (it.unit_id as any)._id || (it.unit_id as any).id
              : it.unit_id,
          quantity: Number(it.quantity) || 1,
          rate: Number(it.rate) || 0,
          discount: Number(it.discount) || 0,
          total: Number(it.total) || 0,
        })),
      };

      if (isEdit && recordId) {
        payload.id = recordId;
        payload._id = recordId;
        await dispatch(updateSale(payload)).unwrap();
      } else {
        await dispatch(addSale(payload)).unwrap();
      }
      setSaved(true);
      setTimeout(() => {
        router.push("/admin/sale");
      }, 700);
    } catch (err: any) {
      console.error("Sale save error:", err);
      if (err?.errors && Array.isArray(err.errors)) {
        const fieldErrors: Record<string, string> = {};
        err.errors.forEach((e: any) => {
          if (e.field) fieldErrors[e.field] = e.message;
        });
        setValidationErrors(fieldErrors);
        setErrorMessage(err?.message || "Validation error. Please verify input.");
      } else {
        setErrorMessage(
          err?.message ||
            (typeof err === "string" ? err : "Failed to save sale invoice. Please check the fields.")
        );
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container-fluid pb-4">
      <PageBreadcrumb title={isEdit ? "Edit" : "Add New"} subtitle="Sale" />

      {!isEdit && loadingInitialSo ? (
        <Card className="shadow-sm border-0">
          <CardBody className="text-center py-5">
            <Spinner animation="border" variant="primary" />
            <div className="mt-2 text-muted fs-13">Loading sale order details...</div>
          </CardBody>
        </Card>
      ) : !isEdit && showSoSelector ? (
        <>
          {errorMessage && (
            <Alert
              variant="danger"
              className="d-flex align-items-center gap-2 mb-3"
              dismissible
              onClose={() => setErrorMessage("")}
            >
              <Icon icon="alert-circle" className="fs-18 flex-shrink-0" />
              <span>{errorMessage}</span>
            </Alert>
          )}
          <SaleOrderSelectList
            loadingSoId={loadingSoId}
            selectedSoId={selectedSo?.id || selectedSo?._id || null}
            onSelectOrder={(so) => handleSelectSaleOrder(so)}
            onSkipSo={() => {
              if (selectedSo) {
                handleClearPrepopulatedSo();
              }
              setErrorMessage("");
              setShowSoSelector(false);
            }}
          />
        </>
      ) : (
        <>
          {saved && (
            <Alert variant="success" className="d-flex align-items-center gap-2 mb-3">
              <Icon icon="check-circle" className="fs-18 flex-shrink-0" />
              <span>Sale invoice saved successfully! Redirecting to list...</span>
            </Alert>
          )}

          {errorMessage && (
            <Alert
              variant="danger"
              className="d-flex align-items-center gap-2 mb-3"
              dismissible
              onClose={() => setErrorMessage("")}
            >
              <Icon icon="alert-circle" className="fs-18 flex-shrink-0" />
              <span>{errorMessage}</span>
            </Alert>
          )}

          {/* Linked Sale Order Banner */}
          {!isEdit && selectedSo && (
            <Alert variant="info" className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3 py-2">
              <div className="d-flex align-items-center gap-2">
                <Icon icon="check-circle" className="text-info fs-18 flex-shrink-0" />
                <div>
                  <strong>Prepopulated from Sale Order: </strong>
                  <span className="font-monospace fw-bold">{linkedSoNo}</span>
                  <span className="text-muted ms-2 fs-12">
                    (Customer, currency, taxes & line items imported)
                  </span>
                </div>
              </div>
              <div className="d-flex align-items-center gap-2">
                <Button
                  size="sm"
                  variant="outline-info"
                  onClick={() => setShowSoSelector(true)}
                  className="d-inline-flex align-items-center gap-1"
                >
                  <Icon icon="refresh-cw" className="fs-12" />
                  <span>Change Sale Order</span>
                </Button>
                <Button
                  size="sm"
                  variant="outline-secondary"
                  onClick={handleClearPrepopulatedSo}
                  className="d-inline-flex align-items-center gap-1"
                >
                  <Icon icon="x" className="fs-12" />
                  <span>Clear Link</span>
                </Button>
              </div>
            </Alert>
          )}

          {!isEdit && !selectedSo && (
            <div className="d-flex align-items-center justify-content-between mb-3 p-2 bg-light border rounded">
              <span className="text-muted fs-13">
                Creating direct sale invoice without linking a sale order.
              </span>
              <Button
                variant="outline-primary"
                size="sm"
                onClick={() => setShowSoSelector(true)}
                className="d-inline-flex align-items-center gap-1"
              >
                <Icon icon="file-text" className="fs-13" />
                <span>Select From Sale Order</span>
              </Button>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            {/* Header Information Card */}
            <Card className="shadow-sm border-0 mb-4">
              <CardHeader className="bg-light py-3 border-bottom d-flex align-items-center justify-content-between">
                <div className="d-flex align-items-center gap-2">
                  <Icon icon="file-text" className="text-primary fs-18" />
                  <h5 className="mb-0 fw-bold">Sale Invoice Details</h5>
                </div>
                <div className="d-flex align-items-center gap-2">
                  {isEdit && (recordId || formData.id || formData._id) && (
                    <Button
                      variant="outline-primary"
                      size="sm"
                      type="button"
                      onClick={() => setShowInvoiceModal(true)}
                      className="d-flex align-items-center gap-1"
                    >
                      <Icon icon="printer" className="fs-14" /> Print Invoice
                    </Button>
                  )}
                  <Link
                    href="/admin/sale"
                    className="btn btn-sm btn-outline-secondary d-flex align-items-center gap-1"
                  >
                    <Icon icon="arrow-left" className="fs-14" /> Back to List
                  </Link>
                </div>
              </CardHeader>

              <CardBody className="p-4">
                {/* Row 1: Sale Invoice No, Customer, Invoice Date */}
                <Row className="g-3">
                  {/* Sale Invoice No */}
                  <Col md={4}>
                    <FormLabel className="fw-semibold d-flex align-items-center justify-content-between mb-1">
                      <span>
                        Sale Invoice No <span className="text-danger">*</span>
                      </span>
                    </FormLabel>
                    <FormControl
                      type="text"
                      placeholder={`e.g. ${salePrefix}/0001/${formData.fin_year || "2026-2027"}`}
                      value={formData.sale_no || ""}
                      onChange={(e) => handleFieldChange("sale_no", e.target.value)}
                      isInvalid={!!validationErrors.sale_no}
                    />
                    {validationErrors.sale_no && (
                      <div className="text-danger fs-12 mt-1">{validationErrors.sale_no}</div>
                    )}
                  </Col>

                  {/* Customer (from Party module) */}
                  <Col md={4}>
                    <FormLabel className="fw-semibold">
                      Customer <span className="text-danger">*</span>
                    </FormLabel>
                    <Select
                      options={customerOptions}
                      value={selectedCustomerOption}
                      onChange={(option) => handleCustomerChange(option ? option.value : "")}
                      placeholder="Select Customer..."
                      isClearable
                      styles={selectStyles}
                      menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                      className={validationErrors.customer_id ? "is-invalid" : ""}
                    />
                    {validationErrors.customer_id && (
                      <div className="text-danger fs-12 mt-1">{validationErrors.customer_id}</div>
                    )}
                  </Col>

                  {/* Invoice Date */}
                  <Col md={4}>
                    <FormLabel className="fw-semibold">
                      Invoice Date <span className="text-danger">*</span>
                    </FormLabel>
                    <FormControl
                      type="date"
                      value={formatDateForInput(formData.invoice_date)}
                      onChange={(e) => handleInvoiceDateChange(e.target.value)}
                      isInvalid={!!validationErrors.invoice_date}
                    />
                    {validationErrors.invoice_date && (
                      <div className="text-danger fs-12 mt-1">{validationErrors.invoice_date}</div>
                    )}
                  </Col>
                </Row>
              </CardBody>
            </Card>

            {/* Line Items Section */}
            <Card className="shadow-sm border-0 mb-4">
              <CardHeader className="bg-light py-3 border-bottom d-flex align-items-center justify-content-between">
                <div className="d-flex align-items-center gap-2">
                  <Icon icon="shopping-cart" className="text-primary fs-18" />
                  <h5 className="mb-0 fw-bold">Items & Services</h5>
                </div>
                {validationErrors.items && (
                  <span className="badge bg-danger-subtle text-danger px-2 py-1 fs-12">
                    {validationErrors.items}
                  </span>
                )}
              </CardHeader>

              <CardBody className="p-0">
                <div className="table-responsive">
                  <Table className="table-hover align-middle mb-0 text-nowrap">
                    <thead className="table-light fs-13 text-secondary">
                      <tr>
                        <th style={{ width: "4%" }} className="text-center">
                          #
                        </th>
                        <th style={{ width: "32%" }}>
                          Service / Product <span className="text-danger">*</span>
                        </th>
                        <th style={{ width: "16%" }}>
                          Unit <span className="text-danger">*</span>
                        </th>
                        <th style={{ width: "12%" }} className="text-end">
                          Quantity <span className="text-danger">*</span>
                        </th>
                        <th style={{ width: "12%" }} className="text-end">
                          Rate ({currencySymbol}) <span className="text-danger">*</span>
                        </th>
                        <th style={{ width: "11%" }} className="text-end">
                          Discount
                        </th>
                        <th style={{ width: "13%" }} className="text-end">
                          Total ({currencySymbol})
                        </th>
                        <th style={{ width: "70px" }} className="text-center">
                          Action
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item, index) => {
                        const currentServiceId =
                          typeof item.service_id === "object"
                            ? (item.service_id as any)._id || (item.service_id as any).id || ""
                            : String(item.service_id || "");
                        const populatedFallback =
                          isEdit && Array.isArray(currentRecord?.items)
                            ? currentRecord.items.find(
                                (ci: any) =>
                                  (item.id && String(ci?.id || ci?._id || "") === String(item.id)) ||
                                  String(
                                    typeof ci?.service_id === "object"
                                      ? ci.service_id?.id || ci.service_id?._id
                                      : ci?.service_id
                                  ) === currentServiceId
                              )?.service_id
                            : null;
                        const selectedService =
                          serviceOptions.find((s) => s.value === currentServiceId) ||
                          (currentServiceId
                            ? (() => {
                                const rawService =
                                  serviceList.find(
                                    (s: any) => String(s.id || s._id) === currentServiceId
                                  ) || populatedFallback;
                                if (!rawService) return null;
                                return {
                                  value: currentServiceId,
                                  label: formatServiceDisplayLabel(
                                    rawService,
                                    serviceList,
                                    categoryList,
                                    subcategoryList,
                                    rawService?.name || "Unnamed Service"
                                  ),
                                };
                              })()
                            : null);

                        const currentUnitId =
                          typeof item.unit_id === "object"
                            ? (item.unit_id as any)._id || (item.unit_id as any).id || ""
                            : String(item.unit_id || "");
                        const selectedUnit =
                          unitOptions.find((u) => u.value === currentUnitId) || null;

                        const isLastRow = index === items.length - 1;

                        return (
                          <tr key={index}>
                            <td className="text-center fw-semibold text-muted fs-13">{index + 1}</td>

                            <td style={{ minWidth: "260px" }}>
                              <Select
                                options={serviceOptions}
                                value={selectedService}
                                onChange={(option) =>
                                  handleItemChange(index, "service_id", option ? option.value : "")
                                }
                                placeholder="Select Service..."
                                isClearable
                                styles={selectStyles}
                                menuPortalTarget={
                                  typeof document !== "undefined" ? document.body : null
                                }
                              />
                              {validationErrors[`item_service_${index}`] && (
                                <div className="text-danger fs-11 mt-1">
                                  {validationErrors[`item_service_${index}`]}
                                </div>
                              )}
                            </td>

                            <td>
                              <Select
                                options={unitOptions}
                                value={selectedUnit}
                                onChange={(option) =>
                                  handleItemChange(index, "unit_id", option ? option.value : "")
                                }
                                placeholder="Select Unit..."
                                isClearable
                                styles={selectStyles}
                                menuPortalTarget={
                                  typeof document !== "undefined" ? document.body : null
                                }
                              />
                              {validationErrors[`item_unit_${index}`] && (
                                <div className="text-danger fs-11 mt-1">
                                  {validationErrors[`item_unit_${index}`]}
                                </div>
                              )}
                            </td>

                            <td>
                              <FormControl
                                type="number"
                                min="0.001"
                                step="any"
                                className="text-end"
                                value={item.quantity === 0 ? "0" : item.quantity || ""}
                                onChange={(e) => handleItemChange(index, "quantity", e.target.value)}
                                isInvalid={!!validationErrors[`item_qty_${index}`]}
                              />
                            </td>

                            <td>
                              <FormControl
                                type="number"
                                min="0"
                                step="any"
                                className="text-end"
                                value={item.rate === 0 ? "0" : item.rate || ""}
                                onChange={(e) => handleItemChange(index, "rate", e.target.value)}
                              />
                            </td>

                            <td>
                              <FormControl
                                type="number"
                                min="0"
                                step="any"
                                className="text-end"
                                value={item.discount === 0 ? "0" : item.discount || ""}
                                onChange={(e) => handleItemChange(index, "discount", e.target.value)}
                              />
                            </td>

                            <td className="text-end fw-semibold text-dark fs-14 pe-3 font-monospace">
                              {currencySymbol}
                              {Number(item.total || 0).toLocaleString("en-IN", {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </td>

                            <td className="text-center">
                              <div className="d-flex align-items-center justify-content-center gap-1">
                                {items.length > 1 && (
                                  <OverlayTrigger
                                    placement="top"
                                    overlay={<Tooltip id={`tooltip-remove-row-${index}`}>Remove</Tooltip>}
                                  >
                                    <Button
                                      variant="outline-danger"
                                      size="sm"
                                      type="button"
                                      className="btn-icon rounded-circle d-flex align-items-center justify-content-center"
                                      style={{ width: "32px", height: "32px" }}
                                      onClick={() => handleRemoveItem(index)}
                                    >
                                      <Icon icon="trash-2" className="fs-14" />
                                    </Button>
                                  </OverlayTrigger>
                                )}

                                {isLastRow && (
                                  <OverlayTrigger
                                    placement="top"
                                    overlay={<Tooltip id={`tooltip-add-row-${index}`}>Add New</Tooltip>}
                                  >
                                    <Button
                                      variant="success"
                                      size="sm"
                                      type="button"
                                      className="btn-icon rounded-circle d-flex align-items-center justify-content-center shadow-sm"
                                      style={{ width: "32px", height: "32px" }}
                                      onClick={handleAddItem}
                                    >
                                      <Icon icon="plus" className="fs-16" />
                                    </Button>
                                  </OverlayTrigger>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </Table>
                </div>
              </CardBody>
            </Card>

            {/* Calculation Summary & Remarks Section */}
            <Row className="g-4 mb-4">
              <Col lg={7}>
                <Card className="shadow-sm border-0 h-100">
                  <CardHeader className="bg-light py-3 border-bottom">
                    <h5 className="mb-0 fw-bold fs-15">Remarks & Terms</h5>
                  </CardHeader>
                  <CardBody className="p-3 d-flex flex-column gap-3">
                    <div>
                      <FormLabel className="fw-semibold">Notes / Remarks</FormLabel>
                      <FormControl
                        as="textarea"
                        rows={4}
                        placeholder="Enter any additional notes, delivery terms, or internal comments..."
                        value={formData.remarks || ""}
                        onChange={(e) => handleFieldChange("remarks", e.target.value)}
                      />
                    </div>

                    {selectedSaleorderId && (
                      <div className="p-2 bg-light rounded border">
                        <FormCheck
                          type="checkbox"
                          id="syncSoInvoiceDate"
                          label="Also sync this Invoice Date and Financial Year back to the linked Sale Order"
                          checked={!!formData.sync_so_invoice_date}
                          onChange={(e) => handleFieldChange("sync_so_invoice_date", e.target.checked)}
                          className="fs-12 text-secondary"
                        />
                      </div>
                    )}

                    <div className="pt-2">
                      <FormCheck
                        type="switch"
                        id="sale-status-switch"
                        label={
                          <span className="fw-semibold text-dark">
                            Active Invoice ({formData.isActive ? "Active" : "Inactive"})
                          </span>
                        }
                        checked={formData.isActive !== false}
                        onChange={(e) => handleFieldChange("isActive", e.target.checked)}
                      />
                    </div>
                  </CardBody>
                </Card>
              </Col>

              <Col lg={5}>
                <Card className="shadow-sm border-0 h-100">
                  <CardHeader className="bg-light py-3 border-bottom d-flex align-items-center justify-content-between">
                    <h5 className="mb-0 fw-bold fs-15">Payment Summary</h5>
                  </CardHeader>
                  <CardBody className="p-4">
                    <div className="d-flex flex-column gap-3">
                      <div className="d-flex align-items-center justify-content-between py-1 border-bottom">
                        <span className="text-secondary fw-semibold">Total Amount (Subtotal):</span>
                        <span className="fw-bold fs-15 text-dark font-monospace">
                          {currencySymbol}
                          {Number(formData.total_amount || 0).toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </span>
                      </div>

                      <Row className="g-2 align-items-center">
                        <Col xs={4}>
                          <span className="text-secondary fw-semibold fs-13">Discount Type:</span>
                        </Col>
                        <Col xs={4}>
                          <FormSelect
                            size="sm"
                            value={formData.discount_type || "fixed"}
                            onChange={(e) => handleFieldChange("discount_type", e.target.value)}
                          >
                            <option value="fixed">Fixed ({currencySymbol})</option>
                            <option value="percentage">Percent (%)</option>
                          </FormSelect>
                        </Col>
                        <Col xs={4}>
                          <FormControl
                            type="number"
                            size="sm"
                            min="0"
                            step="any"
                            className="text-end"
                            placeholder="0"
                            value={formData.discount === 0 ? "0" : formData.discount || ""}
                            onChange={(e) => handleFieldChange("discount", e.target.value)}
                          />
                        </Col>
                      </Row>

                      <div className="d-flex align-items-center justify-content-between py-1 border-bottom text-muted fs-13">
                        <span>Discount Amount:</span>
                        <span className="text-danger fw-semibold font-monospace">
                          -{currencySymbol}
                          {Number(formData.discount_amount || 0).toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </span>
                      </div>

                      <div className="py-2 border-top border-bottom bg-light bg-opacity-50 px-2 rounded">
                        <div className="d-flex align-items-center justify-content-between mb-2">
                          <div className="d-flex align-items-center gap-1">
                            <span className="text-secondary fw-semibold fs-13">
                              {currentTaxType} Rate (%):
                            </span>
                            <span className="badge bg-primary-subtle text-primary fs-11">
                              {currentTaxType}
                            </span>
                          </div>
                          <div className="d-flex align-items-center gap-1" style={{ maxWidth: "140px" }}>
                            <FormControl
                              type="number"
                              size="sm"
                              min="0"
                              max="100"
                              step="any"
                              className="text-end font-monospace fw-semibold"
                              placeholder="0"
                              value={
                                formData.tax_percentage === 0 ? "0" : formData.tax_percentage || ""
                              }
                              onChange={(e) => handleFieldChange("tax_percentage", e.target.value)}
                            />
                            <span className="badge bg-secondary-subtle text-dark fs-12">%</span>
                          </div>
                        </div>

                        <div className="d-flex align-items-center gap-1 mb-2 flex-wrap">
                          <span className="text-muted fs-11 me-1">Slabs:</span>
                          {taxSlabs.map((pct) => (
                            <Button
                              key={pct}
                              variant={
                                Number(formData.tax_percentage) === pct ? "primary" : "outline-secondary"
                              }
                              size="sm"
                              className="py-0 px-2 fs-11"
                              onClick={() => handleFieldChange("tax_percentage", pct)}
                            >
                              {pct}%
                            </Button>
                          ))}
                        </div>

                        <div className="d-flex align-items-center justify-content-between text-muted fs-13">
                          <span>Tax Amount:</span>
                          <span className="text-dark fw-bold font-monospace">
                            +{currencySymbol}
                            {Number(formData.tax_amount || 0).toLocaleString("en-IN", {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </span>
                        </div>
                      </div>

                      <div className="d-flex align-items-center justify-content-between py-1 border-bottom">
                        <div className="d-flex align-items-center gap-2">
                          <span className="text-secondary fw-semibold fs-13">Round Off:</span>
                          <OverlayTrigger
                            placement="top"
                            overlay={<Tooltip id="tooltip-auto-round">Auto calculate round off</Tooltip>}
                          >
                            <Button
                              variant="link"
                              size="sm"
                              className="p-0 text-decoration-none fs-11"
                              onClick={handleAutoRoundOff}
                            >
                              [Auto Round]
                            </Button>
                          </OverlayTrigger>
                        </div>
                        <div className="col-md-4">
                          <FormControl
                            type="number"
                            size="sm"
                            step="any"
                            className="text-end font-monospace"
                            placeholder="0.00"
                            value={formData.round_off === 0 ? "0" : formData.round_off || ""}
                            onChange={(e) => handleFieldChange("round_off", e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="d-flex align-items-center justify-content-between py-2 bg-light px-3 rounded border border-primary border-opacity-25">
                        <span className="fw-bold fs-16 text-primary">Final Amount:</span>
                        <span className="fw-bold fs-18 text-primary font-monospace">
                          {currencySymbol}
                          {Number(formData.final_amount || 0).toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </span>
                      </div>
                    </div>
                  </CardBody>
                </Card>
              </Col>
            </Row>

            <div className="d-flex align-items-center justify-content-end gap-2 pt-2 border-top">
              <Link href="/admin/sale" className="btn btn-outline-secondary px-4">
                Cancel
              </Link>
              <Button
                type="submit"
                variant="primary"
                className="px-4 fw-semibold d-flex align-items-center gap-2"
                disabled={submitting || saleLoading}
              >
                {submitting ? (
                  <>
                    <Spinner size="sm" animation="border" />
                    Saving Invoice...
                  </>
                ) : (
                  <>
                    <Icon icon="check" className="fs-16" />
                    {isEdit ? "Update" : "Save"}
                  </>
                )}
              </Button>
            </div>
          </form>
        </>
      )}

      {/* Invoice Modal for Preview/Print */}
      {showInvoiceModal && (
        <SaleInvoice
          saleId={recordId || formData.id || formData._id}
          sale={{ ...formData, items }}
          show={showInvoiceModal}
          onHide={() => setShowInvoiceModal(false)}
        />
      )}
    </div>
  );
};

const numberToWords = (amount: number, currencyCode = "CAD"): string => {
  if (isNaN(amount) || amount === 0) {
    const cur = currencyCode === "CAD" || currencyCode === "USD" ? "Dollars" : "Rupees";
    return `Zero ${cur} Only`;
  }
  const single = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];
  const teens = [
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
  ];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  const convertTwoDigits = (n: number): string => {
    if (n === 0) return "";
    if (n < 10) return single[n];
    if (n < 20) return teens[n - 10];
    const unit = n % 10;
    return tens[Math.floor(n / 10)] + (unit ? " " + single[unit] : "");
  };

  const convertThreeDigits = (n: number): string => {
    const h = Math.floor(n / 100);
    const rest = n % 100;
    let res = "";
    if (h > 0) res += single[h] + " Hundred";
    if (rest > 0) {
      if (res) res += " and ";
      res += convertTwoDigits(rest);
    }
    return res;
  };

  const integerPart = Math.floor(Math.abs(amount));
  const decimalPart = Math.round((Math.abs(amount) - integerPart) * 100);

  let num = integerPart;
  const crore = Math.floor(num / 10000000);
  num %= 10000000;
  const lakh = Math.floor(num / 100000);
  num %= 100000;
  const thousand = Math.floor(num / 1000);
  num %= 1000;
  const hundreds = num;

  const parts: string[] = [];
  if (crore > 0) parts.push(convertTwoDigits(crore) + " Crore");
  if (lakh > 0) parts.push(convertTwoDigits(lakh) + " Lakh");
  if (thousand > 0) parts.push(convertTwoDigits(thousand) + " Thousand");
  if (hundreds > 0) parts.push(convertThreeDigits(hundreds));

  let words = parts.join(" ").trim();
  if (!words) words = "Zero";

  const currUnit = currencyCode === "CAD" ? "CAD" : currencyCode === "USD" ? "Dollars" : "Rupees";
  let result = `${words} ${currUnit}`;
  if (decimalPart > 0) {
    const subUnit = currencyCode === "CAD" || currencyCode === "USD" ? "Cents" : "Paise";
    result += ` and ${convertTwoDigits(decimalPart)} ${subUnit}`;
  }
  return result + " Only";
};

export default SaleForm;
