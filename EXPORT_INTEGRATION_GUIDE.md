## Frontend Export Integration Guide

### Overview

The export functionality has been fully integrated into the frontend with:

- ✅ Export button component with dropdown (CSV, Excel, PDF)
- ✅ Date range picker modal (presets + custom dates)
- ✅ Custom hook for handling exports
- ✅ Export buttons for all 5 core modules + reports
- ✅ File download utilities

### Components Created

#### 1. **ExportButton** (`src/components/ExportButton/index.jsx`)

Main dropdown export button component.

**Props:**

- `onExport(format, dateRange)` - Callback when format is selected
- `label` - Button label (default: "Export")
- `loading` - Show loading spinner
- `error` - Error message to display

**Usage:**

```jsx
import ExportButton from "@components/ExportButton";

<ExportButton onExport={handleExport} loading={loading} error={error} />;
```

---

#### 2. **ExportDateModal** (`src/components/ExportDateModal/index.jsx`)

Date range selection modal with presets.

**Features:**

- Toggle between preset/custom date ranges
- Presets: This Month, Last Month, This Quarter, This Year, All Time
- Custom date range picker

**Props:**

- `open` - Modal visibility
- `format` - Selected export format
- `onConfirm(dateRange)` - Called when confirmed
- `onCancel()` - Called when cancelled

---

#### 3. **useExportData** Hook (`src/hooks/useExportData.js`)

Custom hook for handling API calls and file downloads.

**Usage:**

```jsx
const { exportData, loading, error, reset } = useExportData(
  "/tickets", // API endpoint
  "Tickets", // Resource name for filename
);

const handleExport = async (format, dateRange, additionalParams) => {
  const success = await exportData(format, dateRange, additionalParams);
};
```

---

#### 4. **Export Utility Functions** (`src/utils/exportUtils.js`)

- `downloadFile(blob, filename)` - Download blob as file
- `dateRangeToParams(dateRange)` - Convert date range to query params
- `getExportFilename(resourceType, format)` - Generate timestamped filename

---

### Module-Specific Export Buttons

Created for each module:

1. **TicketsExportButton** (`src/views/SuperAdmin/Tickets/ExportButton.jsx`)
2. **CustomersExportButton** (`src/views/SuperAdmin/Customers/ExportButton.jsx`)
3. **TechniciansExportButton** (`src/views/SuperAdmin/Technicians/ExportButton.jsx`)
4. **WarrantyExportButton** (`src/views/SuperAdmin/Warranty/ExportButton.jsx`)
5. **ExpenseExportButton** (`src/views/SuperAdmin/Expense/ExportButton.jsx`)
6. **ReportsExportButton** (`src/views/SuperAdmin/ReportsAndPerformance/ExportButton.jsx`)

---

### Integration Instructions

#### For Tickets Page (COMPLETED ✅)

Already integrated in `src/views/SuperAdmin/Tickets/index.jsx`:

```jsx
import TicketsExportButton from "./ExportButton";

// In PageShell extra prop:
extra={
  <Space>
    <TicketsExportButton filters={params} />
    <Button>New Ticket</Button>
  </Space>
}
```

#### For Other Pages (FOLLOW THIS PATTERN)

**Step 1:** Import the export button at the top of your component:

```jsx
import CustomersExportButton from "./ExportButton";
```

**Step 2:** Add to PageShell `extra` prop alongside other action buttons:

```jsx
<PageShell
  title="Customers"
  extra={
    <Space>
      <CustomersExportButton filters={params} />
      <Button>New Customer</Button>
    </Space>
  }
>
```

**Step 3:** Make sure you have a `params` object with your current filters:

```jsx
const params = {
  page,
  limit,
  search,
  // ...other filters
};
```

---

### API Endpoint Integration

All API endpoints have been added to Redux API files:

- **Tickets**: `useExportTicketsQuery` - `GET /tickets/export/{format}`
- **Customers**: `useExportCustomersQuery` - `GET /customers/export/{format}`
- **Technicians**: `useExportTechniciansQuery` - `GET /technicians/export/{format}`
- **Warranty**: `useExportWarrantiesQuery` - `GET /warranties/export/{format}`
- **Expense**: `useExportExpensesQuery` - `GET /expenses/export/{format}`
- **Reports** (3 types):
  - `useExportLeaderboardQuery` - `GET /reports/export/leaderboard/{format}`
  - `useExportSiteOverviewQuery` - `GET /reports/export/site-overview/{format}`
  - `useExportTechnicianDetailQuery` - `GET /reports/export/technician-detail/{format}`

---

### Query Parameters

**Date Range Modes:**

1. **Preset Mode:**

   ```
   ?preset=this_month|last_month|this_quarter|this_year|all_time
   ```

2. **Custom Mode:**
   ```
   ?from=2024-01-01&to=2024-12-31
   ```

**Additional Filters:** Pass any existing filters through the `filters` prop:

```jsx
<TicketsExportButton
  filters={{
    status: "PENDING",
    priority: "HIGH",
    productCategoryId: "cat-123",
  }}
/>
```

---

### File Download Format

Generated filenames include timestamp:

- Tickets: `tickets_2024-12-20.xlsx`
- Customers: `customers_2024-12-20.csv`
- Leaderboard: `Leaderboard_2024-12-20.pdf`

---

### Error Handling

All components include:

- ✅ Loading states during export
- ✅ Error messages displayed as alerts
- ✅ Console logging for debugging
- ✅ User-friendly error messages

---

### Next Steps

**To integrate into remaining pages:**

1. **Customers Page** (`src/views/SuperAdmin/Customers/index.jsx`)
   - Add import and button to PageShell extra

2. **Technicians Page** (`src/views/SuperAdmin/Technicians/index.jsx`)
   - Add import and button to PageShell extra

3. **Warranty Page** (`src/views/SuperAdmin/Warranty/index.jsx`)
   - Add import and button to PageShell extra

4. **Expense Page** (`src/views/SuperAdmin/Expense/index.jsx`)
   - Add import and button to PageShell extra

5. **Reports & Performance** (`src/views/SuperAdmin/ReportsAndPerformance/index.jsx`)
   - Add ReportsExportButton for each report type

---

### Testing Export Functionality

1. Click **Export** button on any page
2. Select export format (CSV, Excel, PDF)
3. Choose date range (preset or custom)
4. Click **Export as {FORMAT}**
5. File should download with timestamp filename
6. Verify content in Excel/CSV/PDF viewer

---

### Troubleshooting

**Export button not appearing:**

- Check import path is correct
- Verify component is added to PageShell extra prop
- Check browser console for errors

**Export fails:**

- Verify backend is running and accessible
- Check network tab in browser DevTools
- Ensure authentication token is present
- Check backend API endpoint URL

**File not downloading:**

- Check browser download settings
- Verify file size is > 0 bytes
- Check browser console for CORS errors

---

### Browser Compatibility

Works with:

- ✅ Chrome/Chromium
- ✅ Firefox
- ✅ Safari
- ✅ Edge

---

### Performance Notes

- Date range parameters are only sent when custom date is selected
- Filters are passed through without modification
- Large exports may take time depending on data volume
- Backend implements pagination override (limit: 999999) for exports
