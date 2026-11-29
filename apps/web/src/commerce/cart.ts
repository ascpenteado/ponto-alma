export type CartItem = {
  key: string;
  id: number;
  name: string;
  image: { src: string; alt: string } | null;
  sku: string;
  quantity: number;
  quantityLimits: {
    minimum: number;
    maximum: number;
    multipleOf: number;
    editable: boolean;
  };
  variation: Array<{ attribute: string; value: string }>;
  total: string;
};

export type Cart = {
  items: CartItem[];
  totals: { currency: string; minorUnit: number; subtotal: string; total: string };
};

export type CartAction =
  | { action: "add"; variantId: number; quantity: number }
  | { action: "update"; key: string; quantity: number }
  | { action: "remove"; key: string };
