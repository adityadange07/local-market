package in.localshop.os.reporting;

import java.time.LocalDate;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/seller/tenants/{tenantId}/reports")
public class SellerReportController {
    private final SellerReportService reports;
    public SellerReportController(SellerReportService reports) { this.reports = reports; }
    @GetMapping("/sales")
    public SellerSalesSummary sales(@PathVariable UUID tenantId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate) {
        return reports.summary(tenantId, fromDate, toDate);
    }
}
