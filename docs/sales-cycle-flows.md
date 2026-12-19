# Sales cycle flows

This note describes the selling screens we are designing, from quotation through sales order and final order. It also covers services and their accessories, returns, payments, expenses, and the ledgers that sit on those documents.

Each section names the decision a person makes on the screen, then what the system does next. Screen labels are written as they appear in the application.

## 1. How the documents connect

A sale moves through a small set of documents. Each document has a job, and the next document is created from the one before it.

| Document | What it records | What it leads to |
|---|---|---|
| Enquiry | The customer’s request and the items they asked for | A draft quotation, when the enquiry is submitted |
| Quotation | Party, items, prices, and terms | A confirmed sales order, when the quotation is submitted |
| Sales Order | The committed order, stock position, slips, and billing | Delivery challans, sample slips, regular slips, and draft final orders |
| DC Slip | Goods issued to the customer and still waiting to be billed | Billing of those issued quantities |
| Sample Slip | Goods issued on approval, with a follow-up date | Return of the sample, or billing of the sample |
| Regular Slip | Stock allocated at billing time, shown as **New REG** until it is billed | A draft final order |
| Final Order | The bill for selected quantities and services | Tally invoice tagging, payment collection, and sales returns |
| Material Return | Unbilled goods coming back from a DC or sample | Stock returns to Warehouse or Store |
| Sales Return | Billed goods coming back from a submitted final order | Stock returns, and a pending credit note |

```mermaid
flowchart TD
  enquiry[Enquiry submitted] --> quotation[Quotation Draft]
  standaloneQuote[New Quotation] --> quotation
  quotation -->|Save| quotation
  quotation -->|Submit| salesOrder[Sales Order Confirmed]
  standaloneOrder[New Sales Order] -->|Confirm| salesOrder
  salesOrder --> dc[DC Slip issued]
  salesOrder --> sample[Sample Slip issued]
  salesOrder --> regular[New REG]
  dc --> review[Review Billing]
  sample --> review
  regular --> review
  salesOrder -->|Express Bill| review
  review --> finalOrder[Final Order Draft]
  finalOrder -->|Tag Tally and Submit| submittedFo[Final Order Submitted]
  dc --> materialReturn[Material Return]
  sample --> materialReturn
  submittedFo --> salesReturn[Sales Return]
  salesOrder --> ledgers[Ledgers]
  quotation --> ledgers
  finalOrder --> ledgers
  enquiry --> payment[Record Payment]
  quotation --> payment
  salesOrder --> payment
  finalOrder --> payment
  payment --> billingLedger[Billing and Payments]
  salesReturn --> billingLedger
  finalOrder --> billingLedger
  enquiry --> expense[Record Expenses]
  quotation --> expense
  salesOrder --> expense
  finalOrder --> expense
  expense --> expenseLedger[Expenses]
  expenseLedger --> saleExpenses[Sale Expenses Mark as Paid]
```

Quick Links on each document open the records that belong to the same sale. A quotation links to its sales order. A sales order links to its quotation and final orders. A final order links back to its sales order.

The same **Ledgers** tab appears on the enquiry, quotation, sales order, and final order. Quantity, billing, payments, and sale expenses recorded anywhere on that sale stay connected to the later documents. A payment taken on the enquiry remains visible after the quotation and sales order exist. A sale expense recorded on the quotation remains on the sales order expense history.

## 2. From quotation to sales order

### 2.1 How a quotation starts

A quotation can start in either of two ways.

**From an enquiry.** On a draft enquiry, **Submit** asks: “Submitting this will create a Sales Quotation.” After confirmation, the enquiry becomes read-only and a draft quotation is created. The quotation receives the enquiry’s party, sales executive, and item lines. Prices on those copied lines start at zero, so they can be set on the quotation.

**As a new quotation.** Selling → Sales Quotation → **New Quotation** opens a blank quotation. Party, sales executive, items, quantities, and prices are entered directly. A lead can be used as the party while the quotation is still a draft.

### 2.2 Preparing the quotation

A draft quotation has four tabs: **Details**, **Quotation**, **Activity Timeline**, and **Ledgers**.

On **Details**, the user chooses the party and sales executive. Mobile number and customer type fill in from the party.

On **Quotation**, the user adds item lines. Each stocked line has quantity, unit of measure, price, amount, available stock, shortage, and remarks. **Enable Split** adds continuation rows so one quoted quantity can be broken into named splits. A service line is priced as one service amount. Quantity and unit of measure stay blank on a new service line. If an older quotation already has saved accessories under that service, the line shows **Accessories**, and Available and Shortage open the accessory stock. A price below the item’s DLP shows **Below DLP**, and the quotation can still be saved. Terms and conditions are entered on the same tab. New accessories that the customer is buying are added as their own stocked lines.

Mock items can be added while the quotation is a draft. They must be converted to regular items before the quotation is submitted.

### 2.3 Decision points on a draft quotation

| Decision | What the user does | What happens |
|---|---|---|
| Keep working | **Save** | The quotation stays **Draft**. Party name and sales executive are required. |
| Record money early | **Actions → Record Payment** | The **Ledgers** tab opens with the payment form. A payment can be recorded before a sales order exists. |
| Record a sale expense | **Actions → Record Expenses** | The expense form opens on **Ledgers**. |
| Submit the quotation | **Submit**, then confirm “Are you sure you want to submit this Quotation?” | The checks below run. If they pass, the quotation becomes **Submitted** and a sales order is created. |

Submit stops, and the quotation stays editable, when either of these is true:

- The party is still a lead. The screen asks to convert the lead to a customer, and opens **Details**.
- A line still uses a mock item. The screen asks to convert mock items to regular items, and opens **Quotation**.

After a successful submit, the quotation is locked. Details and quotation lines can no longer be edited. **Activity Timeline** and **Ledgers** remain available. The new sales order appears in Quick Links.

A quotation can be submitted only once. If a sales order already exists for that quotation, submit reuses the existing order.

### 2.4 What the sales order receives

Submitting the quotation creates the sales order as **Confirmed**. The sales order receives:

- The quotation and enquiry references
- Party, sales executive, date, and remarks
- Item, quantity, price, and remarks for each parent line

Quotation split rows stay on the quotation. The sales order receives the parent quantity. Confirming the sales order also sends its stocked lines to procurement, so shortage and purchase planning can start.

The sales order is ready for slips and billing as soon as it is created from the quotation.

### 2.5 A sales order created without a quotation

**New Sales Order** starts as **Draft**. **Save** keeps it in draft. **Confirm** saves it as **Confirmed** and sends stock demand to procurement.

A draft sales order can be edited. Slips stay unavailable until the order is confirmed. The screen says: “Confirm the Sales Order before creating a slip.”

## 3. From sales order to final order

The sales order **Sales Cart** is the working screen for fulfilment and billing. It shows order value, issued value, final order value, payment received, remaining order value, and final order outstanding. **PAYMENT RECEIVED** and the **Collection** bar use the same receipts as **Billing & Payments**, including a payment recorded earlier on the enquiry or quotation. **FINAL ORDER OUTSTANDING** is the unpaid customer balance after those receipts, refunds, and finalized adjustments. An advance shows on the ledger as a credit **Net Balance**.

The cart is arranged in three areas:

| Area | What it shows |
|---|---|
| **Unissued and Unbilled** | Order lines that still have quantity or service amount left to issue or bill. This is where slips are created. |
| **Issued and Unbilled** | DC slips and sample slips that still have quantity or services waiting to be billed. |
| **Issued and Billed** | Slips and regular slips that have already been billed. |

Stock lines show ordered, available, shortage, issued, pending, and billed quantities. A service line shows the remaining service amount in **Pending**, and **Billed** opens **Service billing** with each final order amount and the remaining balance. Where an older order still has saved accessories, **Ordered** shows **Accessories**, and Available and Shortage open that accessory stock. Clicking an available or issued quantity opens the Warehouse and Store breakdown.

### 3.1 Decision: edit a confirmed sales order

A confirmed sales order is locked for ordinary editing.

| Decision | What the user does | What happens |
|---|---|---|
| Change the order | **Actions → Request Edit Access** | The order becomes editable and shows **Edit Approved**. |
| Keep the changes | **Save** | The confirmed order is updated. |
| Create a slip or bill while edits are unsaved | Create slip, **Review Billing**, **Combine Billing**, or **Express Bill** | The action waits. The screen asks to save the sales order edits first. |

A submitted sales order stays locked. Remaining unbilled quantity can still be billed.

### 3.2 Decision: how goods leave stock

The user selects one or more lines in **Unissued and Unbilled**, then chooses a slip type. At least one line must be selected.

| Decision | When to use it | What happens to stock |
|---|---|---|
| **Create DC Slip** | Goods are going to the customer now and will be billed later | Warehouse and Store stock is deducted when the DC is confirmed |
| **Create Sample Slip** | Goods are going out on approval | Warehouse and Store stock is deducted when the sample is confirmed |
| **Create Regular Slip** | The selected unissued quantity should be billed now | Stock stays until billing is confirmed |
| **Express Bill** | The whole remaining order should be billed | Issued slip quantities are billed, and any remaining unissued quantity is deducted at billing |

Selecting a cart row or a slip disables **Express Bill**. Billing then continues through **Review Billing** or **Combine Billing**.

### 3.3 Create a DC slip

**Create DC Slip** opens **New DC**.

The user decides:

- How many units of each selected item to issue, up to the pending quantity
- How those units are taken from Warehouse and Store
- For each service on the DC, either the accessories used or **No accessories used**
- The Warehouse and Store quantity for each tagged accessory

**Confirm & Issue DC** creates the DC, deducts the issued stock, and places the DC in **Issued and Unbilled**. A DC can contain services, including a service-only DC.

Opening the DC later shows the recorded quantities. If the DC is still unbilled, the dialog also offers **Review Billing**.

### 3.4 Create a sample slip

**Create Sample Slip** opens **New SMP**.

The user decides:

- Which stocked items and quantities to issue
- The Warehouse and Store split
- The required **Follow-up date**

Service items stay off a sample slip. If the selection mixes services and stocked items, the services are left out and the sample continues with the stocked items.

**Confirm Sample Slip** deducts the sample stock, places the sample in **Issued and Unbilled**, and creates a follow-up named for that sample.

A sample can come back through **Record Return** as a material return. Returned sample quantity is closed for billing. Remaining sample quantity is billed through **Review Billing**, the same way a DC is billed. The sample stock was already deducted when the sample was issued, so billing uses that issued quantity.

### 3.5 Create a regular slip

**Create Regular Slip** opens **New REG**. Stock stays in Warehouse and Store until billing is confirmed.

The user decides:

- How many of the pending units to issue now. A quantity below the pending amount is allowed.
- The Warehouse and Store split. An unused facility can be left blank.
- Accessories, or **No accessories used**, for each selected service

**Review Billing** then opens the billing review. Closing **New REG** without billing leaves the sales order unchanged.

### 3.6 Services and accessories

A service and an accessory are different kinds of item, and the screens treat them differently.

| Kind | What it is | What the sale records |
|---|---|---|
| Service | A non-stock item, such as installation | A service amount on the quotation, sales order, and final order |
| Accessory | A stocked item in the **Accessories** group | Quantity taken from Warehouse or Store, used while the service is carried out |
| Ordered stock line | A stocked product, including an accessory sold on its own line | Ordered quantity, issue, return, and billing |

The customer is billed for the service amount. Accessories used only to carry out that service consume stock. They are recorded on the slip, and they stay off the billed amount lines.

#### Where services and accessories are visible

| Screen | Service | Accessory used for the service |
|---|---|---|
| Enquiry | The service can be added as a line. Quantity shows as a dash. | Accessories are chosen later, when the service is issued or billed. |
| Quotation | The service is a priced line. | A new quotation leaves quantity and unit of measure blank. An older quotation with saved accessories shows **Accessories**, with the saved names and quantities. Available and Shortage then show that accessory stock. |
| Sales Cart | **Pending** shows the remaining service amount. **Billed** opens **Service billing**. | Saved accessories from an older order appear under **Ordered** as **Accessories**. The live accessory choice is made on the DC or regular slip. |
| **New DC** and an issued DC | The service appears as **{name} · Service**. | The service requires **Tag accessories (required)** or **No accessories used**. Tagged accessories appear underneath with Warehouse, Store, and issued quantity. A returned accessory shows **Returned**. |
| **New SMP** and a sample slip | Services stay off the sample. | Sample slips carry stocked items only. |
| **New REG** and a billed regular slip | The service appears as **{name} · Service**. On a partial bill, the service can be removed from that slip. | The same accessory choice is required. After billing, the regular slip shows the issued accessory quantities. |
| **Review Billing** | The service is a bill line. **Source** is **Service**. Quantity and unit rate show as a dash. **Amount** is the service charge. | Accessories used for the service are left off the bill lines. |
| Final Order **Billing** | The service is listed with quantity as a dash and with its billed amount. | Accessories used for the service are left off the billing table. |
| **Record Return** | The service amount stays on the final order. Stock coming back is recorded against the accessory or an ordered stock line. | While the service on the DC is still unbilled, the accessory name is available for **Material Return**. |
| Quantity ledger | Service lines stay off this ledger. | Accessory quantities used only for a service stay on the slip. An accessory that was also ordered as its own stock line still appears for that ordered movement. |
| Billing & Payments | The service amount is part of the final order total. | Accessory usage has no separate billed amount on this ledger. |

#### Decision: accessories for a selected service

On a DC or a regular slip, selecting a service means the accessory choice is required before the slip can be confirmed or reviewed.

| Decision | What the user does | What happens |
|---|---|---|
| The service used stocked accessories | Open **Tag accessories (required)**, select the accessories, then enter Warehouse and Store quantities | Those accessory quantities are attached to the service on that slip. |
| The service used no accessories | Select **No accessories used** | The service can proceed with no accessory stock movement. |
| Leave the choice open | Confirm the DC, or open **Review Billing**, while the service still shows **Tag accessories (required)** | The screen asks to review the accessory choice for each service. |

The accessory picker lists stocked items in the **Accessories** group. Selecting accessories clears **No accessories used**. Selecting **No accessories used** clears the tagged accessories.

#### How the system treats the service amount

The service amount is the price on the sales order. Billing can take all of the remaining amount, or a smaller amount while the order is still open.

| Billing situation | Service amount |
|---|---|
| **Express Bill** | The remaining service amount is billed in full. |
| The bill covers the remaining stock, the remaining slips, and the remaining service amount | The remaining service amount is billed in full. |
| Stock, slips, or service balance will still remain after this bill | The amount is editable, up to the remaining amount. |
| The service has already been billed in full | The service line is closed for further billing. |

A sales order becomes **Submitted** only when the remaining stock is covered, no billable slip remains, and every service amount is fully billed. A bill that covers the stock and still leaves a service amount open keeps the sales order **Confirmed**.

When a DC service is included in a final order, that slip’s service is marked billed. The accessory quantities already issued with that service stay with the slip.

#### How the system treats accessory stock

Accessory stock moves with the service’s stock event.

| Event | Stock treatment |
|---|---|
| **Confirm & Issue DC** | Tagged accessory quantities are deducted from Warehouse and Store together with the DC. |
| **Create Draft Final Order** from **New REG**, **Combine Billing**, or **Express Bill**, for a service billed directly | Tagged accessory quantities are deducted when the draft final order is created. |
| **Review Billing** of a DC that already issued the service | The accessory stock already left at DC issue. Billing uses that issued service and leaves the accessory stock unchanged. |
| **Material Return**, while the DC service is still unbilled | Returned accessory quantity comes back to the Warehouse and Store entered on the return, and the DC shows **Returned** on that accessory. |
| The DC service has been billed | Those accessory quantities stay with the billed service. Further return of that service usage is closed. |

An accessory sold as its own order line is treated as ordinary stock. It is issued, returned, billed, and shown on the Quantity ledger as that ordered line. The same item can therefore appear as an ordered stock movement and, separately, as an accessory on a service slip. The Quantity ledger shows the ordered movement.

Saved accessory quantities on an older quotation or sales order remain visible, and they continue to count in Available and Shortage for that historical line. New service usage is tagged on the DC or regular slip.

### 3.7 Decision: what to bill

Every successful billing path creates one draft final order. The review screen is always **Review Billing**, and the confirm button is **Create Draft Final Order**.

| Decision | What the user selects | What is billed |
|---|---|---|
| **Review Billing** | One or more slips in **Issued and Unbilled** | All remaining eligible quantity on those slips, plus their unbilled services |
| **Combine Billing** | Slips and unissued cart lines together | The selected slips, plus the quantity allocated on **New REG** for the selected unissued lines |
| **Create Regular Slip**, then **Review Billing** | Unissued cart lines only | The quantity entered on **New REG** |
| **Express Bill** | No cart or slip selection | The full remaining order: eligible DC and sample quantities first, then the unissued balance |

**Combine Billing** shows how many slips and unissued items are selected. Issued slip stock is billed without being deducted again. **Back to New REG** returns to the allocation screen when the bill includes newly issued stock.

**Express Bill** opens **New REG** for the remaining order balance. Entering a quantity in one facility fills the other facility with the rest of that line. The split must cover the full line quantity before review.

### 3.8 Review Billing

The review lists each line with **Item**, **Source**, **To bill**, **Unit rate**, and **Amount**.

Source is shown as:

- The DC or sample id, when the quantity was already issued
- **New REG**, when the quantity is being issued as part of this bill
- **Service**, for a service amount

The review also shows **Subtotal (excl. GST)** and **Total (incl. GST)**.

Service amounts follow the billing decision:

| Situation | Service amount |
|---|---|
| **Express Bill** | Locked to the remaining service amount |
| This bill covers all remaining stock, all unbilled slips, and the full remaining service amount | Locked to the remaining service amount |
| This bill leaves stock, slips, or service balance still open | Editable, up to the remaining amount, including a partial amount |

**Create Draft Final Order** saves the bill as a **Draft** final order. Stock for newly issued quantities and newly tagged accessories is deducted at this point.

### 3.9 Decision: does this bill finish the sales order?

After the draft final order is created, the sales order status depends on what remains.

| Result of the bill | Sales order status | Final order status |
|---|---|---|
| Some ordered quantity, an unbilled slip, or a service amount is still open | Stays **Confirmed** | **Draft** |
| Remaining stock is covered, no billable slip remains, and every service amount is fully billed | Becomes **Submitted** | **Draft** |

A partial bill can create a draft final order and leave the sales order confirmed, so later slips or bills can continue. A submitted sales order can still be billed for any quantity that remains unbilled.

### 3.10 Finish the final order

A final order created from billing starts as **Draft**. Its tabs are **Details**, **Billing**, **Activity Timeline**, and **Ledgers**.

**Billing** shows the billed items, quantities, rates, and amounts. Service lines show quantity as a dash and carry the billed amount. Beside that tab, **Tally Mapper** records the invoice created in Tally.

| Decision | What the user does | What happens |
|---|---|---|
| Record the Tally invoice | Enter **Tally Invoice Number** and date, then **Tag Tally Invoice** | The final order shows the invoice id instead of **Not Mapped** |
| Submit the final order | **Submit**, then confirm | Party, sales executive, and a tagged Tally invoice are required. The final order becomes **Submitted**. |
| Change invoice details after submit | Open **Tally Mapper** | Invoice details are locked |

Stock for a submitted final order has already moved, either when the DC or sample was issued or when the draft final order was created. Submit records the billed document and locks the Tally details. A **Sales Return** can then take billed stock back from that submitted final order.

## 4. Returns

Returns are recorded from **Actions → Record Return**. The form opens on the **Ledgers** tab of the sales order or final order.

The user chooses the return type, item, date, and the quantity coming back to Warehouse, Store, or both. The system applies that quantity to the eligible documents for the sales order, starting with the earliest matching document.

### 4.1 Material Return

Use **Material Return** when goods are still out and have not been billed.

Eligible quantity is the unbilled quantity on the sales order’s DC slips and sample slips. While a service on that slip is still unbilled, accessories tagged to the service can also be returned.

What happens:

- Stock is added back to the Warehouse and Store quantities entered
- The DC or sample records the returned quantity
- A material return id is created
- The Quantity ledger shows the return for ordered stock lines
- The customer balance stays unchanged, because these goods were still unbilled

A material return that exceeds the unbilled quantity is rejected.

### 4.2 Sales Return

Use **Sales Return** when billed goods are coming back from a submitted final order.

A sales return can be recorded only after the final order is **Submitted**. A draft final order stays closed for sales return, even though its billed quantity already appears on **Billing & Payments**. If the sale has one submitted final order and another final order still in draft, the submitted bill can be returned and the draft bill stays closed.

Eligible items are the stocked lines on that sales order’s submitted final orders.

What happens:

- Stock is added back to the Warehouse and Store quantities entered
- The final order records the returned quantity
- A sales return id is created
- A pending credit note is created for that sales return, with the amount still open
- The Quantity ledger shows a sales return
- The pending credit note appears on **Billing & Payments** until its amount is entered

A sales return is rejected when the final order is still **Draft**, or when the quantity exceeds the billed quantity still available to return. The screen asks to submit the final order before recording a sales return.

### 4.3 Completing the credit note

**Actions → Record Payment**, then **Adjustment → Credit Note**, is used to finish a pending credit note.

If a pending credit note exists, the user selects **Pending Credit Note and Sales Return**, enters the credit amount, and adds it. The credit note becomes final and reduces the customer balance.

## 5. Ledgers

**Ledgers** is the running history of the sale. It has three views: **Quantity**, **Billing & Payments**, and **Expenses**. The header shows **Net Balance**.

The three views stay connected to the same sale, and each view has its own job.

| View | What feeds it | What it changes |
|---|---|---|
| **Quantity** | DC slips, sample slips, final orders, material returns, and sales returns | Stock history for ordered items |
| **Billing & Payments** | Final orders, receipts, refunds, credit notes, and debit notes | Customer **Net Balance** |
| **Expenses** | Sale expenses recorded on the enquiry, quotation, sales order, or final order | Expense total for that sale. Customer **Net Balance** stays on the billing view. |

### 5.1 How the ledgers stay connected

A payment, refund, credit note, debit note, or sale expense is stored against the document where it was recorded, and the later ledgers read that same sale.

| Recorded on | Available while | What the later screens show |
|---|---|---|
| Enquiry | The enquiry is still **Draft** | The enquiry ledger. The quotation ledger also includes the enquiry’s payments and expenses. The sales order ledger includes the enquiry, quotation, and sales order history. |
| Quotation | The quotation is still **Draft** | The quotation ledger, including any earlier enquiry entries. After submit, those entries remain on the quotation **Ledgers** tab and on the sales order. |
| Sales Order | The sales order is open | The sales order ledger, including enquiry and quotation entries. The sales cart **PAYMENT RECEIVED** and **Collection** figures use the same receipts. |
| Final Order | The final order is open | The final order ledger shows the sales order and quotation billing, payments, and expenses for that sale. |

After an enquiry or quotation is submitted, its header actions close. Further payments, returns, and expenses are recorded from the sales order or the final order. The earlier **Ledgers** tab still shows the history.

A draft final order appears on **Billing & Payments** as soon as it is created. Tagging the Tally invoice and submitting the final order leave that billed amount on the ledger.

### 5.2 Quantity

The Quantity ledger starts when stock moves. Quotation lines and sales order lines appear here only after they are issued or billed.

| Column | Meaning |
|---|---|
| **Date** | Date of the movement |
| **ID** | DC, sample, final order, material return, or sales return |
| **Item Name** | The stocked item |
| **Type** | **DC**, **Sample**, **Final Order**, **Material Return**, or **Sales Return** |
| **Issued** | Quantity that left Warehouse or Store on that row |
| **Returned** | Quantity that came back on that row |
| **Billed** | Quantity billed on a final order |
| **Net** | Running issued quantity minus returned quantity, for that item |
| **Unbilled** | Running issued quantity still waiting to be billed, after material returns |

Clicking an issued or returned quantity opens the Warehouse and Store breakup. A final order id opens the Tally invoice mapping.

How the rows build up:

1. Issuing a DC or sample adds an issued row. Net and unbilled increase.
2. A material return of unbilled stock adds a returned row. Net and unbilled decrease.
3. Billing a DC or sample adds a final order row with the billed quantity. Unbilled decreases. The original issue remains the issued row.
4. Billing unissued stock through a regular slip or Express Bill adds a final order row that shows both the issued quantity and the billed quantity, because that stock leaves at billing time.
5. A sales return adds a returned row. Net decreases. Unbilled stays as it was, because those units were already billed.

The Quantity ledger shows ordered stock movements. Service amounts stay on the billing documents. Accessories issued or returned only as part of a service stay on the DC or regular slip, and a material return of those accessory quantities is recorded on the slip.

If the same accessory item is also an ordered line on the DC, sample, or final order, that ordered movement still appears.

Until a DC or sample is issued, the Quantity view says that no material movements have been recorded yet.

### 5.3 Billing & Payments

This view combines final orders and money movements.

| Column | Meaning |
|---|---|
| **Type** | **Final Order**, **Received**, **Refund**, **Credit Note**, or **Debit Note** |
| **Particulars** | The sales order and slips behind a final order, or the payment notes |
| **Billed** | Final order total, or a debit note |
| **Money In** | Amount received |
| **Money Out** | Amount refunded |
| **Adjustments** | Credit note amount |
| **Balance** | Running customer balance |

Draft and submitted final orders both appear. A pending credit note stays on the list, and the balance changes after its amount is finalized. A payment recorded before any final order appears as an advance, and **Net Balance** becomes a credit until billing catches up.

The balance is billed amount, minus receipts, plus refunds, minus finalized credit notes, plus debit notes. That balance is **Net Balance** on the ledger. The sales cart shows the unpaid part of it as **FINAL ORDER OUTSTANDING**.

### 5.4 Expenses

**Actions → Record Expenses** opens the expense form on **Ledgers**. The user chooses a category, date, and amount. Categories are Transport, Installation, Site Visit, Packaging, and Other. Particulars can carry a bill number or note.

The Expenses view shows each expense, a running total of active expenses, and **Edit** or **Cancel**. **Edit** can change the amount and particulars. **Cancel** keeps the row visible and leaves it out of the total.

A sale expense belongs to the sale. It appears on the **Expenses** view of that sale’s ledgers. Customer **Net Balance**, **Billing & Payments**, and the sales cart collection figures stay with the billed amount and the payments.

Paying the sales executive is a separate step on Overview → Budget Allocation → **Sale Expenses**. That list shows the sale reference, sales executive, customer, and **Payment Status**. **Mark as Paid** sets the expense to **Paid**, and the sale’s **Expenses** view then shows the **Paid** badge. **Outstanding Expenses** on that overview falls by the paid amount.

Overview **General Expenses** is the user budget. Sale expenses recorded from the selling ledgers stay on **Sale Expenses**.

## 6. Payments and adjustments

**Actions → Record Payment** opens the payment form on **Ledgers**. The same form is used for a receipt, a refund, and an adjustment.

| Decision | What the user chooses | What the ledgers do |
|---|---|---|
| Take money | **Money In → Received** | **Received** appears on **Billing & Payments**. **Money In** increases, **Net Balance** falls, and the sales cart **PAYMENT RECEIVED** and **Collection** figures update. |
| Return money | **Money Out → Refund** | **Refund** appears on **Billing & Payments**. **Money Out** increases, and **Net Balance** rises. |
| Reduce what the customer owes | **Adjustment → Credit Note** | A standalone credit note is posted at once. A credit note created by a sales return stays pending until its amount is entered. |
| Increase what the customer owes | **Adjustment → Debit Note** | **Debit Note** adds to **Billed** and to **Net Balance**. |

The user enters the date, an amount greater than zero, and optional reference notes. A received payment, refund, debit note, or standalone credit note is posted immediately.

When a sales return has created a pending credit note, **Credit Note** asks for **Pending Credit Note and Sales Return**. The user selects that note, enters the credit amount, and adds it. The same credit note id then shows the amount, and the customer balance falls.

A payment recorded before billing is still a receipt on the sale. It reduces **Net Balance** straight away, and later final orders are collected against that advance.

## 7. One sale, from quotation to ledger

This is the same sale followed through the screens.

1. An enquiry is submitted. A draft quotation is created with the requested items and prices at zero.
2. Prices and terms are entered. **Save** keeps the quotation in draft. An advance can be recorded with **Actions → Record Payment**. That receipt appears on the quotation **Billing & Payments** view and reduces **Net Balance**.
3. The party is a customer, and any mock items have been converted. **Submit** locks the quotation and creates a confirmed sales order. The advance remains on the sales order ledger, and the sales cart shows it under **PAYMENT RECEIVED**.
4. On the sales order, four LED panels and the installation service are selected and **Create DC Slip** is used. Warehouse quantity is entered for the panels. The installation line appears as **Installation · Service**. The accessory choice is required: cable and driver are tagged with Warehouse quantities, or the service is marked **No accessories used**. **Confirm & Issue DC** deducts the panel stock and any tagged accessory stock. The DC appears in **Issued and Unbilled**. Opening the DC shows the service and its accessories.
5. The Quantity ledger now shows the four panels as issued on that DC. The installation amount stays on the sales cart, and the service accessories stay on the DC. If cable was also ordered as its own stock line and issued, that ordered cable quantity appears on the Quantity ledger.
6. One panel comes back before billing. **Record Return → Material Return** adds that unit to stock. The Quantity ledger shows the material return, and unbilled quantity falls.
7. The remaining DC quantity is selected and **Review Billing** is opened. The review lists the panels against the DC id, and the service against **Service**. Because other order quantity is still open, the service amount can be edited. **Create Draft Final Order** creates a draft final order. The sales order stays confirmed.
8. The remaining unissued quantity is selected and billed with **Create Regular Slip**. **New REG** records the Warehouse and Store split. Review and **Create Draft Final Order** deduct that stock and create a second draft final order.
9. When this last bill covers the remaining stock and the full remaining service amount, the sales order becomes **Submitted**. Both final orders stay **Draft**.
10. Each draft final order is opened, a Tally invoice number is tagged, and the final order is submitted. Invoice details then lock.
11. A further payment is recorded on the sales order. **Billing & Payments** shows both final orders, the earlier advance, the new receipt, and the updated balance. The sales cart **Collection** bar uses those same receipts.
12. A site visit expense is recorded with **Actions → Record Expenses**. It appears on the sale’s **Expenses** view. **Net Balance** stays with the billed amount and the payments. On Overview → **Sale Expenses**, **Mark as Paid** marks that expense **Paid**, and the sale ledger shows the **Paid** badge.
13. After the final order is submitted, a billed panel can come back. **Sales Return** adds the stock back and creates a pending credit note. The credit note is completed from **Record Payment**, and the balance is reduced. A sales return recorded while the final order is still **Draft** is rejected.

## 8. Decision summary

| Stage | Decision | Result |
|---|---|---|
| Enquiry | Submit | Draft quotation is created |
| Quotation | Save | Quotation stays draft |
| Quotation | Submit, with a customer and regular items | Quotation locks, and a confirmed sales order is created |
| Sales order | Confirm a draft order | Order becomes confirmed, and stock demand goes to procurement |
| Sales order | Request Edit Access, then Save | A confirmed order can be changed |
| Sales order | Create DC Slip | Stock is issued now, and the DC waits to be billed |
| Sales order | Create Sample Slip | Sample stock is issued, and a follow-up date is set |
| Sales order | Select a service on a DC or regular slip | Accessories are tagged, or **No accessories used** is selected, before the slip can continue |
| Sales order | Create Regular Slip | Quantity is allocated for billing, and stock waits for the bill |
| Sales order | Review Billing | Selected issued slips are billed |
| Sales order | Combine Billing | Selected slips and newly allocated unissued quantity are billed together |
| Sales order | Express Bill | The remaining order balance is billed |
| Review Billing | Create Draft Final Order | A draft final order is created |
| Review Billing | Leave quantity, slips, or service amount open | Sales order stays confirmed |
| Review Billing | Cover remaining stock, slips, and service amounts | Sales order becomes submitted |
| Final order | Tag Tally Invoice, then Submit | Final order becomes submitted, and invoice details lock |
| Return | Material Return | Unbilled DC or sample stock comes back |
| Return | Sales Return, after the final order is submitted | Billed final order stock comes back, and a pending credit note is created |
| Return | Sales Return while the final order is still Draft | The return is rejected until the final order is submitted |
| Enquiry or quotation | Record Payment while the document is draft | The receipt stays on that sale and remains visible on the quotation and sales order ledgers |
| Sales order or final order | Record Payment | Receipts, refunds, and adjustments update **Billing & Payments**, **Net Balance**, and the sales cart collection figures |
| Sales return | Complete the pending credit note from Record Payment | The credit amount is finalized and the customer balance falls |
| Enquiry, quotation, sales order, or final order | Record Expenses | The expense is added to that sale’s **Expenses** view |
| Sale Expenses | Mark as Paid | The expense shows **Paid** on the sale ledger, and outstanding sale expenses fall |
