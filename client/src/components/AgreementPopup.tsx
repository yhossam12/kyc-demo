import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { FileText, CreditCard, Calendar } from "lucide-react";

interface AgreementPopupProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AgreementPopup({ isOpen, onClose }: AgreementPopupProps) {
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [terms, setTerms] = useState<any[]>([]);
  const [activePlans, setActivePlans] = useState<any[]>([]);
  const [monthlyInvoices, setMonthlyInvoices] = useState<any[]>([]);
  const { toast } = useToast();

  useEffect(() => {
    if (isOpen) {
      console.log("Agreement popup opened, fetching data...");
      fetchData();
    }
  }, [isOpen]);

  const fetchData = async () => {
    try {
      const token = localStorage.getItem("authToken");

      // Fetch agreement terms
      const termsResponse = await fetch("/api/rental-agreement/terms", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (termsResponse.ok) {
        const termsData = await termsResponse.json();
        setTerms(termsData);
      }

      // Fetch active orders (plans)
      const ordersResponse = await fetch("/api/user/orders", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (ordersResponse.ok) {
        const ordersData = await ordersResponse.json();
        const active = ordersData.filter(
          (order: any) => order.status === "delivered" && order.remainingPayments > 0
        );
        setActivePlans(active);

        // Calculate upcoming invoices from active orders
        const upcomingInvoices = calculateUpcomingInvoices(active);
        setMonthlyInvoices(upcomingInvoices);
      }
    } catch (error) {
      console.error("Error fetching data:", error);
    }
  };

  const calculateUpcomingInvoices = (orders: any[]) => {
    if (!orders.length) return [];

    // Group orders by payment method (like invoice generation does)
    const groupedByPaymentMethod = orders.reduce((acc: any, order: any) => {
      const key = order.paymentMethod || 'cod';
      if (!acc[key]) {
        acc[key] = [];
      }
      acc[key].push(order);
      return acc;
    }, {});

    const upcomingInvoices: any[] = [];

    // For each payment method group, calculate monthly invoices
    Object.entries(groupedByPaymentMethod).forEach(([paymentMethod, ordersList]: [string, any]) => {
      // Get the earliest next billing date among all orders in this group
      const earliestBillingDate = ordersList.reduce((earliest: Date | null, order: any) => {
        if (!order.nextBillingDate) return earliest;
        const billingDate = new Date(order.nextBillingDate);
        if (!earliest || billingDate < earliest) {
          return billingDate;
        }
        return earliest;
      }, null);

      if (!earliestBillingDate) return;

      // Generate invoices for the next 12 months
      const maxRemainingPayments = Math.max(...ordersList.map((o: any) => o.remainingPayments || 0));
      const monthsToGenerate = Math.min(12, maxRemainingPayments);

      for (let i = 0; i < monthsToGenerate; i++) {
        const invoiceDate = new Date(earliestBillingDate);
        invoiceDate.setMonth(invoiceDate.getMonth() + i);

        // Calculate total amount for this month
        let totalAmount = 0;
        const currency = ordersList[0].currency || 'USD';

        ordersList.forEach((order: any) => {
          // Check if this order still has payments remaining for this month
          const orderStartDate = order.nextBillingDate ? new Date(order.nextBillingDate) : new Date();
          const monthsFromStart = Math.floor((invoiceDate.getTime() - orderStartDate.getTime()) / (1000 * 60 * 60 * 24 * 30));

          if (monthsFromStart >= 0 && monthsFromStart < (order.remainingPayments || 0)) {
            const monthlyAmount = order.monthlyAmount || 0;
            const taxRate = parseFloat(order.taxRate || "0");
            const taxAmount = Math.round(monthlyAmount * taxRate);
            totalAmount += monthlyAmount + taxAmount;
          }
        });

        if (totalAmount > 0) {
          upcomingInvoices.push({
            id: `upcoming-${paymentMethod}-${invoiceDate.getFullYear()}-${invoiceDate.getMonth() + 1}`,
            month: invoiceDate.toLocaleString("default", { month: "long" }),
            year: invoiceDate.getFullYear(),
            totalAmount: totalAmount,
            currency: currency,
            paymentMethod: paymentMethod,
            dueDate: invoiceDate,
          });
        }
      }
    });

    // Sort by due date
       return upcomingInvoices.sort((a, b) =>
      new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()
    );
  };
  const getDeviceInfo = () => {
    const nav = navigator as any;
    // Fallbacks for compatibility with older browsers
    const userAgentData = nav.userAgentData || {};
    const brands = userAgentData.brands || [];
    const browserName =
      brands.length > 0
        ? brands.map((b: any) => b.brand).join(", ")
        : (nav.userAgent.match(/(firefox|chrome|safari|edge|opera)/i)?.[0] ?? "Unknown");
    return {
      ipAddress: "Captured on server",
      deviceName: nav.platform || "Unknown",
      browserName: browserName,
      userAgent: nav.userAgent,
      platform: nav.platform,
      screenResolution: `${window.screen.width}x${window.screen.height}`,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    };
  };


  const handleAccept = async () => {
    if (!agreed) {
      toast({
        title: "Please agree to terms",
        description: "You must agree to the terms and conditions to continue",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      const deviceInfo = getDeviceInfo();

      // Get actual IP address from server
      const ipResponse = await fetch("https://api.ipify.org?format=json");
      const ipData = await ipResponse.json();

      // Format agreement text as HTML string
      const formattedAgreementText = terms
        .map((term) => `<h3>${term.title}</h3>${term.content}`)
        .join('\n\n');

      // Calculate simplified monthly invoices that match what's displayed in the table
      let simplifiedMonthlyInvoices = [];
      if (monthlyInvoices.length > 0) {
        // Calculate monthly amounts once (same logic as table display)
        let monthlyAmountWithoutTax = 0;
        let monthlyAmountWithTax = 0;

        activePlans.forEach((plan) => {
          const monthlyAmount = plan.monthlyAmount || 0;
          const taxRate = parseFloat(plan.taxRate || "0");
          const taxAmount = Math.round(monthlyAmount * taxRate);

          monthlyAmountWithoutTax += monthlyAmount;
          monthlyAmountWithTax += monthlyAmount + taxAmount;
        });

        const baseDate = new Date(monthlyInvoices[0].dueDate);
        const currency = monthlyInvoices[0].currency;

        // Generate 12 months of simplified data
        simplifiedMonthlyInvoices = Array.from({ length: 12 }).map((_, index) => {
          const monthDate = new Date(baseDate);
          monthDate.setMonth(baseDate.getMonth() + index);

          return {
            month: monthDate.toLocaleString('default', { month: 'long', year: 'numeric' }),
            paymentDate: monthDate.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' }),
            amountWithoutTax: monthlyAmountWithoutTax.toFixed(2),
            amountWithTax: monthlyAmountWithTax.toFixed(2),
            currency: currency.toUpperCase()
          };
        });
      }

      const response = await apiRequest("POST", "/api/user/accept-agreement", {
        ...deviceInfo,
        ipAddress: ipData.ip,
        agreementText: formattedAgreementText,
        activePlans: JSON.stringify(activePlans),
        monthlyInvoices: JSON.stringify(simplifiedMonthlyInvoices),
      });

      if (response.ok) {
        toast({
          title: "Success",
          description: "Terms and conditions accepted successfully",
        });
        onClose();
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to accept terms and conditions",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-2xl">Terms & Conditions Agreement</DialogTitle>
        </DialogHeader>

        {/* Agreement Terms */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5" />
                Agreement Terms
              </CardTitle>
            </CardHeader>
            <CardContent className="max-h-60 overflow-y-auto">
              {terms.map((term) => (
                <div key={term.id} className="mb-4">
                  <h4 className="font-semibold">{term.title}</h4>
                  <div
                    className="text-sm text-gray-600"
                    dangerouslySetInnerHTML={{ __html: term.content }}
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Active Plans */}
          {activePlans.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CreditCard className="h-5 w-5" />
                  Your Active Plans ({activePlans.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse">
                      <thead>
                        <tr className="border-b bg-gray-50">
                          <th className="text-left p-2 font-semibold text-sm">Order ID</th>
                          <th className="text-left p-2 font-semibold text-sm">Item Name</th>
                          <th className="text-left p-2 font-semibold text-sm">QTY</th>
                          <th className="text-left p-2 font-semibold text-sm">Rate</th>
                          <th className="text-left p-2 font-semibold text-sm">Monthly</th>
                          <th className="text-left p-2 font-semibold text-sm">Monthly With Tax</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activePlans.map((plan) => {
                          const items = typeof plan.items === "string" ? JSON.parse(plan.items) : plan.items;
                          const taxRate = parseFloat(plan.taxRate || "0");
                          const monthlyAmount = plan.monthlyAmount || 0;
                          const taxAmount = Math.round(monthlyAmount * taxRate);
                          const monthlyWithTax = monthlyAmount + taxAmount;

                          return items.map((item: any, index: number) => (
                            <tr key={`${plan.id}-${index}`} className="border-b">
                              {index === 0 && (
                                <td className="p-2 text-sm" rowSpan={items.length}>#{plan.id}</td>
                              )}
                              <td className="p-2 text-sm">{item.name}</td>
                              <td className="p-2 text-sm">{item.quantity || 1}</td>
                              <td className="p-2 text-sm">
                                {(() => {
                                  // Parse items if it's a string
                                  const itemData = typeof item === 'string' ? JSON.parse(item) : item;

                              if (!itemData.product?.variants || !itemData.variantId) {
                                // Fallback: calculate from monthly amount
                                const rate = (monthlyAmount / item.quantity).toFixed(2);
                                return `${rate} ${plan.currency?.toUpperCase()}`;
                              }
                              // Find the matching variant
                              const variant = itemData.product.variants.find((v: any) => v.id === itemData.variantId);
                              if (!variant) {
                                // Fallback: calculate from monthly amount
                                const rate = (monthlyAmount / item.quantity).toFixed(2);
                                return `${rate} ${plan.currency?.toUpperCase()}`;
                              }
                                  const currency = plan.currency?.toLowerCase() || 'usd';
                                  const duration = itemData.duration || 3;
                                  let rate = 0;

                                  // Get price based on duration and currency
                                  if (duration === 3) {
                                    rate = currency === 'aed' ? variant.price3MonthsAED :
                                           currency === 'sar' ? variant.price3MonthsSAR :
                                           variant.price3Months;
                                  } else if (duration === 6) {
                                    rate = currency === 'aed' ? variant.price6MonthsAED :
                                           currency === 'sar' ? variant.price6MonthsSAR :
                                           variant.price6Months;
                                  } else if (duration === 12) {
                                    rate = currency === 'aed' ? variant.price12MonthsAED :
                                           currency === 'sar' ? variant.price12MonthsSAR :
                                           variant.price12Months;
                                  }
                                  return `${rate.toFixed(2)} ${plan.currency?.toUpperCase()}`;
                                })()}
                              </td>
                              {index === 0 && (
                                <>
                                  <td className="p-2 text-sm" rowSpan={items.length}>
                                    {monthlyAmount.toFixed(2)} {plan.currency?.toUpperCase()}
                                  </td>
                                  <td className="p-2 text-sm" rowSpan={items.length}>
                                    {monthlyWithTax.toFixed(2)} {plan.currency?.toUpperCase()}
                                  </td>
                                </>
                              )}
                            </tr>
                          ));
                        })}
                      </tbody>
                    </table>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Monthly Invoices */}
          {monthlyInvoices.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="h-5 w-5" />
                  Monthly Invoices (Next 12 Months)
                </CardTitle>
              </CardHeader>
              <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse">
                      <thead>
                        <tr className="border-b bg-gray-50">
                          <th className="text-left p-2 font-semibold text-sm">Month</th>
                          <th className="text-left p-2 font-semibold text-sm">Payment Date</th>
                          <th className="text-left p-2 font-semibold text-sm">Amount</th>
                          <th className="text-left p-2 font-semibold text-sm">Amount With Tax</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(() => {
                          // Calculate next month's total once
                          let monthlyAmountWithoutTax = 0;
                          let monthlyAmountWithTax = 0;

                          activePlans.forEach((plan) => {
                            const monthlyAmount = plan.monthlyAmount || 0;
                            const taxRate = parseFloat(plan.taxRate || "0");
                            const taxAmount = Math.round(monthlyAmount * taxRate);

                            monthlyAmountWithoutTax += monthlyAmount;
                            monthlyAmountWithTax += monthlyAmount + taxAmount;
                          });

                          const baseDate = new Date(monthlyInvoices[0].dueDate);

                          // Display the same amount for all 12 months
                          return Array.from({ length: 12 }).map((_, index) => {
                            const monthDate = new Date(baseDate);
                            monthDate.setMonth(baseDate.getMonth() + index);

                            return (
                              <tr key={index} className="border-b">
                                <td className="p-2 text-sm">
                                  {monthDate.toLocaleString('default', { month: 'long', year: 'numeric' })}
                                  </td>
                                  <td className="p-2 text-sm">
                                    {monthDate.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })}
                                </td>
                                <td className="p-2 text-sm font-medium">
                                  {monthlyAmountWithoutTax.toFixed(2)} {monthlyInvoices[0].currency.toUpperCase()}
                                </td>
                                <td className="p-2 text-sm font-medium">
                                  {monthlyAmountWithTax.toFixed(2)} {monthlyInvoices[0].currency.toUpperCase()}
                                </td>
                              </tr>
                            );
                          });
                        })()}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-2 bg-gray-50">
                          <td className="p-2 text-sm font-semibold" colSpan={2}>Total (12 Months)</td>
                          <td className="p-2 text-sm font-bold text-blue-600">
                            {(() => {
                              let monthlyAmountWithoutTax = 0;
                              activePlans.forEach((plan) => {
                                monthlyAmountWithoutTax += plan.monthlyAmount || 0;
                              });
                              const grandTotalWithoutTax = monthlyAmountWithoutTax * 12;
                              return `${grandTotalWithoutTax.toFixed(2)} ${monthlyInvoices[0].currency.toUpperCase()}`;
                            })()}
                          </td>
                          <td className="p-2 text-sm font-bold text-blue-600">
                            {(() => {
                              let monthlyAmountWithTax = 0;
                              activePlans.forEach((plan) => {
                                const monthlyAmount = plan.monthlyAmount || 0;
                                const taxRate = parseFloat(plan.taxRate || "0");
                                const taxAmount = Math.round(monthlyAmount * taxRate);
                                monthlyAmountWithTax += monthlyAmount + taxAmount;
                              });
                              const grandTotalWithTax = monthlyAmountWithTax * 12;
                              return `${grandTotalWithTax.toFixed(2)} ${monthlyInvoices[0].currency.toUpperCase()}`;
                            })()}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Agreement Checkbox */}
        <div className="flex items-center space-x-2 p-4 bg-gray-50 rounded">
          <Checkbox id="agree" checked={agreed} onCheckedChange={setAgreed} />
          <label
            htmlFor="agree"
            className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
          >
            I have read and agree to the terms and conditions
          </label>
        </div>

        {/* Action Buttons */}
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button onClick={handleAccept} disabled={loading || !agreed}>
            {loading ? "Processing..." : "I Agree & Submit"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}