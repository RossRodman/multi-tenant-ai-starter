import type { BillingAccount } from "@repo/billing";

import { Card } from "@/components/card";
import { Pill } from "@/components/pill";
import { Th } from "@/components/table";
import { money } from "@/lib/billing";
import { formatDate } from "@/lib/format";

const INVOICE_TONES: Record<string, string> = {
  paid: "bg-success-muted text-success-muted-foreground",
  open: "bg-warning-muted text-warning-muted-foreground",
  uncollectible: "bg-destructive-muted text-destructive-muted-foreground",
  void: "bg-hover text-chip",
};

export function InvoicesCard({ invoices }: { invoices: BillingAccount["invoices"] | undefined }) {
  return (
    <Card className="flex flex-col gap-4 p-6" aria-labelledby="invoices">
      <h2 id="invoices" className="text-base font-bold">
        Invoices
      </h2>
      {invoices && invoices.length > 0 ? (
        <div className="-mx-6 overflow-x-auto">
          <table className="w-full min-w-[30rem] border-collapse text-sm">
            <thead>
              <tr>
                <Th>Date</Th>
                <Th>Amount</Th>
                <Th>Status</Th>
                <Th>
                  <span className="sr-only">Download</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((invoice) => (
                <tr key={invoice.id} className="border-b border-input last:border-b-0">
                  <td className="px-4 py-3">{formatDate(invoice.date)}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {money(invoice.amount, invoice.currency)}
                  </td>
                  <td className="px-4 py-3">
                    <Pill className={INVOICE_TONES[invoice.status] ?? INVOICE_TONES.void}>
                      {invoice.status.charAt(0).toUpperCase() + invoice.status.slice(1)}
                    </Pill>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {invoice.pdfUrl ? (
                      <a
                        href={invoice.pdfUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[13px] font-semibold text-link underline-offset-4 hover:underline"
                      >
                        Download PDF
                      </a>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No invoices yet.</p>
      )}
    </Card>
  );
}
