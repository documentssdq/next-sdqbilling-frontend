"use client";

import React, { useEffect, useState, useMemo, useCallback } from "react";
import {
  Card,
  CardHeader,
  CardFooter,
  Spinner,
  OverlayTrigger,
  Tooltip,
  Button,
  FormSelect,
} from "react-bootstrap";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import type { RootState } from "@/redux/store";
import {
  fetchSaleorder,
  SaleorderRecord,
} from "@/redux/slices/admin/saleorderSlice";
import type { PartyRecord } from "@/redux/slices/admin/partySlice";
import { setAvailableFinYears } from "@/redux/slices/admin/financialYearSlice";
import useFinYearFilter from "@/hooks/useFinYearFilter";
import DataTable from "@/components/table/DataTable";
import TablePagination from "@/components/table/TablePagination";
import Icon from "@/components/wrappers/Icon";
import SaleorderInvoice from "../../saleorder/components/SaleorderInvoice";
import {
  createColumnHelper,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  SortingState,
  Row as TableRow,
  useReactTable,
} from "@tanstack/react-table";

interface SaleOrderSelectListProps {
  loadingSoId: string | null;
  selectedSoId?: string | null;
  onSelectOrder: (so: SaleorderRecord) => void;
  onSkipSo: () => void;
}

const formatDate = (dateStr?: string | Date | null) => {
  if (!dateStr) return "—";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr);
    return d.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return String(dateStr);
  }
};

const SaleOrderSelectList: React.FC<SaleOrderSelectListProps> = ({
  loadingSoId,
  selectedSoId,
  onSelectOrder,
  onSkipSo,
}) => {
  const dispatch = useAppDispatch();
  const { records, error } = useAppSelector(
    (state: RootState) => state.saleorder || { records: [], loading: false, error: null }
  );
  const { records: partyList } = useAppSelector(
    (state: RootState) => state.party || { records: [] }
  );

  const { selectedFinYear, matchesFinYearWhere } = useFinYearFilter<SaleorderRecord>();

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [sorting, setSorting] = useState<SortingState>([]);
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 10 });
  const [printInvoiceId, setPrintInvoiceId] = useState<string | null>(null);
  const [fetchingList, setFetchingList] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) setFetchingList(true);
      dispatch(fetchSaleorder({ fin_year: selectedFinYear }))
        .finally(() => {
          if (active) setFetchingList(false);
        });
    });
    return () => {
      active = false;
    };
  }, [dispatch, selectedFinYear]);

  useEffect(() => {
    const yearsInRecords = (records || [])
      .map((r: SaleorderRecord) => r.fin_year)
      .filter((y): y is string => typeof y === "string" && y.trim().length > 0);
    if (yearsInRecords.length > 0) {
      dispatch(setAvailableFinYears(yearsInRecords));
    }
  }, [records, dispatch]);

  const getCustomerName = useCallback(
    (record: SaleorderRecord) => {
      if (typeof record.customer_id === "object" && record.customer_id) {
        return record.customer_id.name || "";
      }
      const cId = String(record.customer_id || "");
      if (!cId) return "";
      const match = (partyList || []).find(
        (p: PartyRecord) => String(p.id || p._id) === cId
      );
      return match?.name || cId;
    },
    [partyList]
  );

  const getCurrencySymbol = (record: SaleorderRecord) => {
    if (typeof record.currency_id === "object" && record.currency_id) {
      return record.currency_id.symbol || record.currency_id.code || "₹";
    }
    return "₹";
  };

  const filteredRecords = useMemo(() => {
    return (records || []).filter((r: SaleorderRecord) => {
      const term = searchTerm.toLowerCase();
      const customerName = getCustomerName(r).toLowerCase();
      const orderNo = (r.sale_order_no || r.sale_no || "").toLowerCase();
      const invoiceNo = (r.invoice_no || r.reference_no || "").toLowerCase();
      const remarks = (r.remarks || "").toLowerCase();
      const finYear = (r.fin_year || "").toLowerCase();

      const matchesSearch =
        orderNo.includes(term) ||
        invoiceNo.includes(term) ||
        remarks.includes(term) ||
        finYear.includes(term) ||
        customerName.includes(term);

      const isActiveStatus = r.isActive !== false ? "Active" : "Inactive";
      const matchesStatus = statusFilter === "All" || isActiveStatus === statusFilter;
      const matchesFinYear = matchesFinYearWhere(r);
      return matchesSearch && matchesStatus && matchesFinYear;
    });
  }, [records, searchTerm, statusFilter, matchesFinYearWhere, getCustomerName]);

  const columnHelper = createColumnHelper<SaleorderRecord>();

  const columns = [
    columnHelper.accessor("sale_order_no", {
      header: "Sale Order No",
      cell: ({ row }) => {
        const recordId = row.original.id || row.original._id || "";
        const isCurrentlySelected = !!selectedSoId && selectedSoId === recordId;
        return (
          <div className="d-flex align-items-center gap-2">
            <div className="fw-bold text-dark fs-13 font-monospace">
              {row.original.sale_order_no || row.original.sale_no || "—"}
            </div>
            {isCurrentlySelected && (
              <span className="badge bg-success-subtle text-success fs-10">Selected</span>
            )}
          </div>
        );
      },
    }),
    columnHelper.accessor("customer_id", {
      header: "Customer",
      cell: ({ row }) => {
        const customer = row.original.customer_id;
        const name = typeof customer === "object" && customer ? customer.name : getCustomerName(row.original) || "—";
        const phone = typeof customer === "object" && customer?.phone ? customer.phone : null;
        const gstin = typeof customer === "object" && customer?.gstin ? customer.gstin : null;
        const taxType = row.original.tax_type || (typeof customer === "object" ? customer?.taxType : null) || "GST";
        return (
          <div>
            <div className="fw-semibold text-dark fs-14">{name}</div>
            <div className="d-flex align-items-center gap-1 text-muted fs-11 mt-1 flex-wrap">
              {phone && <span>{phone}</span>}
              {gstin && (
                <span className="badge bg-light text-secondary border fs-10">
                  {taxType}: {gstin}
                </span>
              )}
            </div>
          </div>
        );
      },
    }),
    columnHelper.accessor("invoice_date", {
      header: "Order Date",
      cell: ({ row }) => (
        <div className="text-secondary fs-13">
          {formatDate(row.original.invoice_date || row.original.order_date)}
        </div>
      ),
    }),
    columnHelper.accessor("invoice_no", {
      header: "Reference #",
      cell: ({ row }) => (
        <div className="text-muted fs-13 font-monospace">
          {row.original.invoice_no || row.original.reference_no || "—"}
        </div>
      ),
    }),
    columnHelper.accessor("final_amount", {
      header: "Final Amount",
      cell: ({ row }) => {
        const sym = getCurrencySymbol(row.original);
        const taxPct = Number(row.original.tax_percentage) || 0;
        return (
          <div className="text-end">
            <div className="fw-bold text-primary fs-14 font-monospace">
              {sym}
              {Number(row.original.final_amount || 0).toLocaleString("en-IN", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </div>
            {taxPct > 0 && (
              <span className="badge bg-light text-muted border fs-10 mt-1">
                {row.original.tax_type || "Tax"} {taxPct}%
              </span>
            )}
          </div>
        );
      },
    }),
    columnHelper.accessor("isActive", {
      header: "Status",
      cell: ({ row }) => {
        const isActive = row.original.isActive !== false;
        const variant = isActive ? "success" : "danger";
        const label = isActive ? "Active" : "Inactive";
        const icon = isActive ? "check-circle" : "alert-triangle";
        return (
          <div className="d-inline-flex align-items-center gap-1">
            <span
              className={`badge bg-${variant}-subtle text-${variant} badge-label d-inline-flex align-items-center gap-1`}
            >
              <Icon icon={icon} className="fs-xs" />
              <span>{label}</span>
            </span>
          </div>
        );
      },
    }),
    columnHelper.display({
      id: "actions",
      header: "Actions",
      cell: ({ row }: { row: TableRow<SaleorderRecord> }) => {
        const recordId = row.original.id || row.original._id || "";
        const isLoadingThis = loadingSoId === recordId;
        return (
          <div className="d-flex align-items-center gap-1">
            <OverlayTrigger
              placement="top"
              overlay={<Tooltip id={`so-preview-${recordId}`}>Print Order</Tooltip>}
            >
              <Button
                size="sm"
                type="button"
                className="btn-default btn-icon rounded-circle"
                onClick={() => setPrintInvoiceId(recordId)}
              >
                <Icon icon="printer" className="fs-lg text-primary" />
              </Button>
            </OverlayTrigger>
            <OverlayTrigger
              placement="top"
              overlay={<Tooltip id={`so-add-${recordId}`}>Add to Sale Invoice Form</Tooltip>}
            >
              <Button
                size="sm"
                type="button"
                variant="primary"
                disabled={!!loadingSoId}
                onClick={() => onSelectOrder(row.original)}
                className="d-inline-flex align-items-center gap-1 fw-semibold px-2 py-1"
              >
                {isLoadingThis ? (
                  <>
                    <Spinner size="sm" animation="border" />
                    <span>Loading...</span>
                  </>
                ) : (
                  <>
                    <Icon icon="plus" className="fs-sm" />
                    <span>Add</span>
                  </>
                )}
              </Button>
            </OverlayTrigger>
          </div>
        );
      },
    }),
  ];

  const table = useReactTable({
    data: filteredRecords,
    columns,
    state: { sorting, pagination },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  return (
    <>
      <Card className="border shadow-sm mb-3">
        <CardHeader className="d-flex flex-wrap align-items-center justify-content-between gap-2 border-bottom py-2 bg-light">
          <div className="d-flex align-items-center gap-2">
            <span className="badge bg-primary text-white p-2 rounded-circle d-inline-flex">
              <Icon icon="file-text" className="fs-16" />
            </span>
            <div>
              <h5 className="mb-0 fw-bold fs-15 text-dark">
                Step 1: Select Approved Sale Order (Proforma Invoice)
              </h5>
              <small className="text-muted">
                Choose an existing Sale Order to auto-populate invoice line items, or skip to create a direct Sale invoice.
              </small>
            </div>
          </div>
          <div className="d-flex align-items-center gap-2">
            <Button
              variant="outline-secondary"
              size="sm"
              onClick={onSkipSo}
              className="d-inline-flex align-items-center gap-1"
            >
              <Icon icon="arrow-right" className="fs-14" />
              <span>Skip / Create Direct Sale Invoice</span>
            </Button>
          </div>
        </CardHeader>

        <div className="p-3 border-bottom bg-body-tertiary">
          <div className="row g-2 align-items-center">
            <div className="col-12 col-md-5">
              <div className="input-group input-group-sm">
                <span className="input-group-text bg-white border-end-0">
                  <Icon icon="search" className="text-muted" />
                </span>
                <input
                  type="text"
                  className="form-control border-start-0"
                  placeholder="Search order no, customer, reference..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>
            <div className="col-6 col-md-3">
              <FormSelect
                size="sm"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="All">All Statuses</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </FormSelect>
            </div>
            <div className="col-6 col-md-4 text-md-end text-muted fs-12">
              Showing <strong>{filteredRecords.length}</strong> sale order{filteredRecords.length === 1 ? "" : "s"}
            </div>
          </div>
        </div>

        <div className="table-responsive">
          {fetchingList ? (
            <div className="text-center py-5">
              <Spinner animation="border" variant="primary" />
              <div className="text-muted mt-2 fs-13">Loading sale orders...</div>
            </div>
          ) : (
            <DataTable<SaleorderRecord>
              table={table}
              emptyMessage="No Sale Orders found matching your criteria. Click 'Skip / Create Direct Sale Invoice' to proceed manually."
            />
          )}
        </div>

        {filteredRecords.length > 0 && (
          <CardFooter className="border-0 bg-white pt-2 pb-4 px-4">
            <TablePagination
              totalItems={filteredRecords.length}
              start={table.getState().pagination.pageIndex * table.getState().pagination.pageSize + 1}
              end={Math.min(
                (table.getState().pagination.pageIndex + 1) * table.getState().pagination.pageSize,
                filteredRecords.length
              )}
              previousPage={() => table.previousPage()}
              canPreviousPage={table.getCanPreviousPage()}
              pageCount={table.getPageCount()}
              pageIndex={table.getState().pagination.pageIndex}
              setPageIndex={(index: number) => table.setPageIndex(index)}
              nextPage={() => table.nextPage()}
              canNextPage={table.getCanNextPage()}
              showInfo={true}
              itemsName="sale orders"
            />
          </CardFooter>
        )}
      </Card>

      {printInvoiceId && (
        <SaleorderInvoice
          orderId={printInvoiceId}
          show={!!printInvoiceId}
          onHide={() => setPrintInvoiceId(null)}
        />
      )}
    </>
  );
};

export default SaleOrderSelectList;
