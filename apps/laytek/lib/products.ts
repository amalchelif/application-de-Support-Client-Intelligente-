export type LaytekProduct = {
  id: string;
  name: string;
  category: "Phones" | "Laptops" | "Gaming" | "Home";
  brand: string;
  stock: number;
  price: number;
  currency: "TND";
  image: string;
  shortDescription: string;
  features: string[];
  badge?: string;
};

export const laytekProducts: LaytekProduct[] = [
  {
    id: "LT-PH-001",
    name: "iPhone 15 Pro 256GB",
    category: "Phones",
    brand: "Apple",
    stock: 19,
    price: 4599,
    currency: "TND",
    image: "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=900&q=80",
    shortDescription: "Flagship Apple smartphone with premium titanium design and pro camera.",
    features: ["A17 Pro", "256GB storage", "120Hz ProMotion", "USB-C"],
    badge: "Best Seller",
  },
  {
    id: "LT-LP-002",
    name: "MacBook Pro M4 16GB RAM",
    category: "Laptops",
    brand: "Apple",
    stock: 9,
    price: 7899,
    currency: "TND",
    image: "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=900&q=80",
    shortDescription: "High-performance MacBook Pro for developers, creatives, and power users.",
    features: ["Apple M4 chip", "16GB unified memory", "512GB SSD", "Liquid Retina XDR"],
    badge: "New",
  },
  {
    id: "LT-GM-003",
    name: "RX900 Gaming Monitor 32\"",
    category: "Gaming",
    brand: "RazeX",
    stock: 8,
    price: 1899,
    currency: "TND",
    image: "https://images.unsplash.com/photo-1593640408182-31c70c8268f5?auto=format&fit=crop&w=900&q=80",
    shortDescription: "Immersive curved monitor tuned for competitive gaming sessions.",
    features: ["32-inch display", "165Hz refresh rate", "1ms response", "HDR support"],
  },
  {
    id: "LT-HM-004",
    name: "SmartClean Robo Vacuum S9",
    category: "Home",
    brand: "HomeIQ",
    stock: 17,
    price: 1299,
    currency: "TND",
    image: "https://images.unsplash.com/photo-1585771724684-38269d6639fd?auto=format&fit=crop&w=900&q=80",
    shortDescription: "Intelligent robot vacuum with app controls and scheduled cleaning.",
    features: ["Smart mapping", "Auto dock", "HEPA filter", "Voice assistant ready"],
  },
  {
    id: "LT-PH-005",
    name: "Pulse Buds ANC",
    category: "Phones",
    brand: "Pulse",
    stock: 42,
    price: 349,
    currency: "TND",
    image: "https://images.unsplash.com/photo-1518444065439-e933c06ce9cd?auto=format&fit=crop&w=900&q=80",
    shortDescription: "Compact ANC earbuds for commute, work, and clear voice calls.",
    features: ["Active noise cancellation", "24h battery", "Bluetooth 5.3", "Fast charging"],
  },
  {
    id: "LT-LP-006",
    name: "CoreStation WorkPro",
    category: "Laptops",
    brand: "Core",
    stock: 6,
    price: 5299,
    currency: "TND",
    image: "https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=900&q=80",
    shortDescription: "Reliable workstation laptop for office, coding, and multitasking.",
    features: ["Intel Core Ultra", "32GB RAM", "1TB SSD", "Thunderbolt ports"],
    badge: "Pro",
  },
];

export function getLaytekProductById(id: string) {
  return laytekProducts.find((item) => item.id === id) ?? null;
}
