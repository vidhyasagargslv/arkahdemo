# Arkah Lighting project scope

## Design system

See the [design system audit](design-system.md) for design tokens, typography, colors, spacing, and themes.

## Item master

Sales Quotation and Sales Order no longer support tagging accessories under non-stock items. Enter new stocked accessories as standalone lines. Existing saved accessory allocations are read-only and remain part of their original stock and billing calculations.

**HSN Code** and **GST Rate** are mandatory fields on Item records. Require both when saving a new or edited Item, including when a Mock Item is converted into an Item. This requirement applies to the resulting Item record.

Both fields are optional on Mock Items. Carry any entered values into the Item form during conversion.

## Master record creation

Open new Lead, Customer, Supplier, Item, and Mock Item forms in a modal from dashboard create actions. Keep the originating screen available behind the dialog and preserve the existing return paths when creating or converting a record from another workflow.
