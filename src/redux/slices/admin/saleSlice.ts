import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";

export interface PaginationInfo {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface SaleItem {
  id?: string;
  _id?: string;
  sale_id?: string;
  saleorder_id?: string;
  service_id: string | { _id?: string; id?: string; name?: string; hsn_sac?: string; [key: string]: any };
  quantity: number;
  unit_id: string | { _id?: string; id?: string; name?: string; [key: string]: any };
  rate: number;
  discount: number;
  total: number;
}

export interface SaleRecord {
  id?: string;
  _id?: string;
  sale_no?: string;
  saleorder_id?:
    | string
    | {
        _id?: string;
        id?: string;
        sale_order_no?: string;
        sale_no?: string;
        invoice_date?: string;
        final_amount?: number;
        isActive?: boolean;
        [key: string]: any;
      }
    | null;
  fin_year?: string;
  customer_id?:
    | string
    | {
        _id?: string;
        id?: string;
        name?: string;
        phone?: string;
        email?: string;
        gstin?: string;
        address?: string;
        taxType?: string;
        currency_id?: any;
        country_id?: any;
        city_id?: any;
        [key: string]: any;
      };
  currency_id?:
    | string
    | { _id?: string; id?: string; name?: string; code?: string; symbol?: string; [key: string]: any }
    | null;
  tax_type?: "GST" | "VAT" | "None" | string;
  tax_percentage?: number;
  invoice_date?: string;
  challan_date?: string | null;
  due_date?: string | null;
  invoice_no?: string;
  reference_no?: string;
  items?: SaleItem[];
  sale_details?: SaleItem[];
  total_amount?: number;
  discount_type?: "fixed" | "percentage" | string;
  discount?: number;
  discount_amount?: number;
  tax_amount?: number;
  round_off?: number;
  final_amount?: number;
  remarks?: string;
  isActive?: boolean;
  sync_so_invoice_date?: boolean;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: any;
}

interface SaleState {
  records: SaleRecord[];
  financialYears: string[];
  currentRecord: SaleRecord | null;
  pagination?: PaginationInfo;
  loading: boolean;
  error: string | null;
}

const initialState: SaleState = {
  records: [],
  financialYears: [],
  currentRecord: null,
  loading: false,
  error: null,
};

const getAuthHeaders = (): Record<string, string> => {
  const token =
    typeof window !== "undefined"
      ? localStorage.getItem("token") || sessionStorage.getItem("token")
      : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export const getFinancialYear = (date: string | Date = new Date()): string => {
  const d = new Date(date);
  const valid = !isNaN(d.getTime());
  const year = valid ? d.getFullYear() : new Date().getFullYear();
  const month = valid ? d.getMonth() : new Date().getMonth();
  const startYear = month >= 3 ? year : year - 1;
  return `${startYear}-${startYear + 1}`;
};

export const generateDefaultSaleNo = (
  records: SaleRecord[] = [],
  targetDate: string | Date = new Date(),
  customFinYear?: string,
  customPrefix: string = "INV"
) => {
  const cleanPrefix = (customPrefix || "INV").replace(/\/+$/, "").trim() || "INV";
  const fy =
    customFinYear && customFinYear !== "All"
      ? customFinYear
      : getFinancialYear(targetDate);
  const escaped = cleanPrefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const escapedFy = fy.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const newRegex = new RegExp(`^${escaped}/(\\d+)/${escapedFy}$`, "i");
  const legacyRegex = new RegExp(`^${escaped}/${escapedFy}/(\\d+)$`, "i");

  let fyCount = 0;
  let maxSeq = 0;
  const existingNumbers = new Set<string>();

  for (const r of records) {
    const recordFy =
      r.fin_year?.trim() || (r.invoice_date ? getFinancialYear(r.invoice_date) : "");
    if (recordFy === fy) {
      fyCount++;
    }
    const no = r.sale_no;
    if (no) {
      existingNumbers.add(no.trim().toUpperCase());
      const match = no.match(newRegex) || no.match(legacyRegex);
      if (match && match[1]) {
        const num = parseInt(match[1], 10);
        if (!isNaN(num) && num > maxSeq) {
          maxSeq = num;
        }
      }
    }
  }

  let seq = Math.max(fyCount, maxSeq) + 1;
  let candidate = `${cleanPrefix}/${String(seq).padStart(4, "0")}/${fy}`;
  while (existingNumbers.has(candidate.toUpperCase())) {
    seq += 1;
    candidate = `${cleanPrefix}/${String(seq).padStart(4, "0")}/${fy}`;
  }
  return candidate;
};

export const fetchSaleFinancialYears = createAsyncThunk<
  string[],
  void,
  { rejectValue: string }
>("sale/fetchFinancialYears", async () => {
  try {
    const res = await fetch(`${API_BASE_URL}/admin/sale/financial-years`, {
      headers: { ...getAuthHeaders() },
    });
    const json = await res.json().catch(() => null);
    if (json && json.success && Array.isArray(json.data)) {
      return json.data;
    }
    return [getFinancialYear()];
  } catch {
    return [getFinancialYear()];
  }
});

export const fetchNextSaleNo = createAsyncThunk<
  string,
  { invoiceDate?: string; finYear?: string; prefix?: string } | string | undefined,
  { rejectValue: string }
>("sale/fetchNextSaleNo", async (payload, { rejectWithValue }) => {
  try {
    const params = new URLSearchParams();
    if (typeof payload === "string") {
      if (payload) params.append("invoice_date", payload);
    } else if (payload && typeof payload === "object") {
      if (payload.invoiceDate) params.append("invoice_date", payload.invoiceDate);
      if (payload.finYear && payload.finYear !== "All") params.append("fin_year", payload.finYear);
      if (payload.prefix) params.append("prefix", payload.prefix);
    }
    const queryString = params.toString();
    const url = `${API_BASE_URL}/admin/sale/next-number${queryString ? `?${queryString}` : ""}`;
    const res = await fetch(url, {
      headers: { ...getAuthHeaders() },
    });
    const json = await res.json().catch(() => null);
    if (json && json.success && json.data?.sale_no) {
      return json.data.sale_no;
    }
    return rejectWithValue("Failed to fetch next sale number");
  } catch (error: any) {
    return rejectWithValue(error.message || "Error fetching next sale number");
  }
});

export const fetchSale = createAsyncThunk<
  SaleRecord[],
  { fin_year?: string; search?: string } | void,
  { rejectValue: string; state: any }
>("sale/fetchSale", async (params, { getState, rejectWithValue }) => {
  try {
    const state = getState();
    const storedFinYear =
      typeof window !== "undefined" ? localStorage.getItem("global_fin_year") : null;
    const activeFinYear =
      params && typeof params.fin_year !== "undefined"
        ? params.fin_year
        : state.financialYear?.selectedFinYear || storedFinYear || getFinancialYear();

    const query = new URLSearchParams();
    if (activeFinYear && activeFinYear !== "All") {
      query.append("fin_year", activeFinYear);
    }
    if (params && params.search) {
      query.append("search", params.search);
    }
    const queryString = query.toString();
    const url = `${API_BASE_URL}/admin/sale${queryString ? `?${queryString}` : ""}`;
    const res = await fetch(url, {
      headers: { ...getAuthHeaders() },
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      return rejectWithValue(json?.message || "Failed to fetch sale");
    }
    if (json && json.success && json.data) {
      return json.data.map((item: any) => ({
        ...item,
        id: item.id || item._id,
        _id: item._id || item.id,
      }));
    }
    return rejectWithValue("Invalid data received");
  } catch (error: any) {
    return rejectWithValue(error.message || "Error fetching sale");
  }
});

export const getSaleById = createAsyncThunk<
  SaleRecord,
  string,
  { rejectValue: string }
>("sale/getSaleById", async (id, { rejectWithValue }) => {
  try {
    const res = await fetch(`${API_BASE_URL}/admin/sale/${id}`, {
      headers: { ...getAuthHeaders() },
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      return rejectWithValue(json?.message || "Failed to fetch sale details");
    }
    if (json && json.success && json.data) {
      return {
        ...json.data,
        id: json.data.id || json.data._id,
        _id: json.data._id || json.data.id,
      };
    }
    return rejectWithValue("Invalid data received");
  } catch (error: any) {
    return rejectWithValue(error.message || "Error fetching sale details");
  }
});

export const addSale = createAsyncThunk<
  SaleRecord,
  SaleRecord,
  { rejectValue: any }
>("sale/addSale", async (record, { rejectWithValue }) => {
  try {
    const res = await fetch(`${API_BASE_URL}/admin/sale`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },
      body: JSON.stringify(record),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) {
      return rejectWithValue(json || { message: "Failed to add sale" });
    }
    return {
      ...json.data,
      id: json.data?.id || json.data?._id,
      _id: json.data?._id || json.data?.id,
    };
  } catch (error: any) {
    return rejectWithValue(error.message || "Error adding sale");
  }
});

export const updateSale = createAsyncThunk<
  SaleRecord,
  SaleRecord,
  { rejectValue: any }
>("sale/updateSale", async (record, { rejectWithValue }) => {
  try {
    const targetId = record.id || record._id;
    const res = await fetch(`${API_BASE_URL}/admin/sale/${targetId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },
      body: JSON.stringify(record),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) {
      return rejectWithValue(json || { message: "Failed to update sale" });
    }
    return {
      ...json.data,
      id: json.data?.id || json.data?._id,
      _id: json.data?._id || json.data?.id,
    };
  } catch (error: any) {
    return rejectWithValue(error.message || "Error updating sale");
  }
});

export const statusSale = createAsyncThunk<
  { id: string; isActive: boolean },
  { id: string; status: boolean },
  { rejectValue: string }
>("sale/statusSale", async ({ id, status }, { rejectWithValue }) => {
  try {
    const res = await fetch(`${API_BASE_URL}/admin/sale/status/${id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },
      body: JSON.stringify({ status }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) {
      return rejectWithValue(json?.message || "Failed to update status");
    }
    return { id, isActive: status };
  } catch (error: any) {
    return rejectWithValue(error.message || "Error updating status");
  }
});

export const deleteSale = createAsyncThunk<
  string,
  string,
  { rejectValue: string }
>("sale/deleteSale", async (id, { rejectWithValue }) => {
  try {
    const res = await fetch(`${API_BASE_URL}/admin/sale/${id}`, {
      method: "DELETE",
      headers: { ...getAuthHeaders() },
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      return rejectWithValue(json?.message || "Failed to delete sale");
    }
    if (json && json.success) {
      return id;
    }
    return rejectWithValue(json?.message || "Failed to delete sale");
  } catch (error: any) {
    return rejectWithValue(error.message || "Error deleting sale");
  }
});

const saleSlice = createSlice({
  name: "sale",
  initialState,
  reducers: {
    clearSaleError(state) {
      state.error = null;
    },
    clearCurrentSale(state) {
      state.currentRecord = null;
    },
  },
  extraReducers: (builder) => {
    // Fetch
    builder.addCase(fetchSale.pending, (state) => {
      state.loading = true;
      state.error = null;
    });
    builder.addCase(fetchSale.fulfilled, (state, action) => {
      state.loading = false;
      state.records = action.payload;
    });
    builder.addCase(fetchSale.rejected, (state, action) => {
      state.loading = false;
      state.error = action.payload || "Failed to fetch sale";
    });

    // Get by ID
    builder.addCase(getSaleById.pending, (state) => {
      state.loading = true;
      state.error = null;
    });
    builder.addCase(getSaleById.fulfilled, (state, action) => {
      state.loading = false;
      state.currentRecord = action.payload;
    });
    builder.addCase(getSaleById.rejected, (state, action) => {
      state.loading = false;
      state.error = action.payload || "Failed to fetch sale details";
    });

    // Add
    builder.addCase(addSale.pending, (state) => {
      state.loading = true;
      state.error = null;
    });
    builder.addCase(addSale.fulfilled, (state, action) => {
      state.loading = false;
      state.records.unshift(action.payload);
      state.currentRecord = action.payload;
    });
    builder.addCase(addSale.rejected, (state, action) => {
      state.loading = false;
      if (typeof action.payload === "object" && action.payload?.errors) {
        state.error = null;
      } else {
        state.error = action.payload?.message || action.payload || "Failed to add sale";
      }
    });

    // Update
    builder.addCase(updateSale.pending, (state) => {
      state.loading = true;
      state.error = null;
    });
    builder.addCase(updateSale.fulfilled, (state, action) => {
      state.loading = false;
      const targetId = action.payload.id || action.payload._id;
      const index = state.records.findIndex((r) => (r.id || r._id) === targetId);
      if (index !== -1) {
        state.records[index] = action.payload;
      }
      state.currentRecord = action.payload;
    });
    builder.addCase(updateSale.rejected, (state, action) => {
      state.loading = false;
      if (typeof action.payload === "object" && action.payload?.errors) {
        state.error = null;
      } else {
        state.error = action.payload?.message || action.payload || "Failed to update sale";
      }
    });

    // Status
    builder.addCase(statusSale.fulfilled, (state, action) => {
      const index = state.records.findIndex((r) => (r.id || r._id) === action.payload.id);
      if (index !== -1) {
        state.records[index].isActive = action.payload.isActive;
      }
      if (
        state.currentRecord &&
        (state.currentRecord.id || state.currentRecord._id) === action.payload.id
      ) {
        state.currentRecord.isActive = action.payload.isActive;
      }
    });

    // Delete
    builder.addCase(deleteSale.pending, (state) => {
      state.loading = true;
      state.error = null;
    });
    builder.addCase(deleteSale.fulfilled, (state, action) => {
      state.loading = false;
      state.records = state.records.filter((r) => (r.id || r._id) !== action.payload);
    });
    builder.addCase(deleteSale.rejected, (state, action) => {
      state.loading = false;
      state.error = action.payload || "Failed to delete sale";
    });

    // Financial Years
    builder.addCase(fetchSaleFinancialYears.fulfilled, (state, action) => {
      state.financialYears = action.payload;
    });
  },
});

export const { clearSaleError, clearCurrentSale } = saleSlice.actions;
export default saleSlice.reducer;
