"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const crypto_1 = __importDefault(require("crypto"));
const db_1 = require("../config/db");
const models_1 = require("../models");
const biometricCrypto_1 = require("../services/biometricCrypto");
const CATEGORIES = [
    { name: "Starters", slug: "starters", description: "Freshly prepared small plates & appetizers", displayOrder: 1 },
    { name: "Main Course", slug: "main-course", description: "Chef-crafted signature entrees", displayOrder: 2 },
    { name: "Beverages", slug: "beverages", description: "Artisan coffees, mocktails & fresh juices", displayOrder: 3 },
    { name: "Desserts", slug: "desserts", description: "House-baked pastries & sweet finishes", displayOrder: 4 },
    { name: "Snacks", slug: "snacks", description: "Light bites & café favorites", displayOrder: 5 },
];
const MENU_ITEMS = [
    // Starters (6)
    { itemId: "ITM-101", name: "Truffle Garlic Bread", category: "Starters", price: 8.5, prep: 8, veg: true, pop: true, desc: "Toasted sourdough brushed with black truffle butter & herbs." },
    { itemId: "ITM-102", name: "Crispy Calamari Rings", category: "Starters", price: 13.0, prep: 10, veg: false, pop: true, desc: "Golden fried squid served with lemon aioli dip." },
    { itemId: "ITM-103", name: "Burrata & Heirloom Tomato", category: "Starters", price: 14.5, prep: 7, veg: true, pop: false, desc: "Creamy burrata, basil pesto, aged balsamic glaze." },
    { itemId: "ITM-104", name: "Wild Mushroom Soup", category: "Starters", price: 9.0, prep: 8, veg: true, pop: false, desc: "Velvety roasted porcini & thyme cream soup." },
    { itemId: "ITM-105", name: "Herb Chicken Satay", category: "Starters", price: 12.0, prep: 12, veg: false, pop: true, desc: "Grilled skewers with roasted peanut dipping sauce." },
    { itemId: "ITM-106", name: "Avocado Bruschetta", category: "Starters", price: 10.5, prep: 6, veg: true, pop: false, desc: "Smashed avocado, chili flakes, poached tomato on ciabatta." },
    // Main Course (8)
    { itemId: "ITM-107", name: "Truffle Mushroom Pasta", category: "Main Course", price: 21.0, prep: 16, veg: true, pop: true, desc: "Tagliatelle tossed in creamy wild mushroom truffle sauce." },
    { itemId: "ITM-108", name: "Grilled Atlantic Salmon", category: "Main Course", price: 26.5, prep: 18, veg: false, pop: true, desc: "Pan-seared salmon with asparagus and citrus beurre blanc." },
    { itemId: "ITM-109", name: "Wood-Fired Margherita Pizza", category: "Main Course", price: 17.5, prep: 14, veg: true, pop: true, desc: "San Marzano tomatoes, fresh mozzarella, sweet basil." },
    { itemId: "ITM-110", name: "Herb Roasted Half Chicken", category: "Main Course", price: 22.0, prep: 20, veg: false, pop: false, desc: "Free-range chicken, garlic mash, rosemary jus." },
    { itemId: "ITM-111", name: "Wagyu Beef Smash Burger", category: "Main Course", price: 19.5, prep: 15, veg: false, pop: true, desc: "Double patty, aged cheddar, caramelized onions, brioche." },
    { itemId: "ITM-112", name: "Mediterranean Quinoa Bowl", category: "Main Course", price: 16.0, prep: 10, veg: true, pop: false, desc: "Roasted veggies, hummus, feta, pomegranate vinaigrette." },
    { itemId: "ITM-113", name: "Spicy Prawns Linguine", category: "Main Course", price: 24.0, prep: 16, veg: false, pop: false, desc: "Garlic chili tiger prawns with cherry tomatoes & parsley." },
    { itemId: "ITM-114", name: "Paneer Tikka Flatbread", category: "Main Course", price: 18.0, prep: 14, veg: true, pop: true, desc: "Smoky spiced cottage cheese, peppers, mint yogurt drizzle." },
    // Beverages (6)
    { itemId: "ITM-115", name: "Artisan Flat White", category: "Beverages", price: 5.5, prep: 4, veg: true, pop: true, desc: "Double ristretto with velvety microfoam milk." },
    { itemId: "ITM-116", name: "Iced Caramel Macchiato", category: "Beverages", price: 6.25, prep: 4, veg: true, pop: true, desc: "Cold espresso layered over vanilla milk & salted caramel." },
    { itemId: "ITM-117", name: "Yuzu Mint Sparkler", category: "Beverages", price: 7.0, prep: 3, veg: true, pop: true, desc: "Refreshing Japanese citrus soda with muddled fresh mint." },
    { itemId: "ITM-118", name: "Cold-Pressed Green Glow", category: "Beverages", price: 7.5, prep: 3, veg: true, pop: false, desc: "Kale, cucumber, green apple, ginger & lemon." },
    { itemId: "ITM-119", name: "Belgian Hot Chocolate", category: "Beverages", price: 6.0, prep: 5, veg: true, pop: false, desc: "70% dark chocolate ganache steamed with organic milk." },
    { itemId: "ITM-120", name: "Classic Peach Iced Tea", category: "Beverages", price: 5.0, prep: 2, veg: true, pop: false, desc: "House-brewed Assam tea infused with ripe peach." },
    // Desserts (5)
    { itemId: "ITM-121", name: "Classic Espresso Tiramisu", category: "Desserts", price: 10.5, prep: 4, veg: true, pop: true, desc: "Mascarpone mousse layered with espresso-soaked ladyfingers." },
    { itemId: "ITM-122", name: "Warm Molten Lava Cake", category: "Desserts", price: 11.0, prep: 10, veg: true, pop: true, desc: "Rich chocolate fondant served with vanilla bean gelato." },
    { itemId: "ITM-123", name: "Burnt Basque Cheesecake", category: "Desserts", price: 10.0, prep: 4, veg: true, pop: false, desc: "Caramelized crust with a silky creamy center." },
    { itemId: "ITM-124", name: "Pistachio Rose Croissant", category: "Desserts", price: 7.5, prep: 3, veg: true, pop: false, desc: "Flaky laminated pastry filled with pistachio cream." },
    { itemId: "ITM-125", name: "Berry Panna Cotta", category: "Desserts", price: 9.0, prep: 3, veg: true, pop: false, desc: "Vanilla cream custard topped with mixed berry compote." },
    // Snacks (5)
    { itemId: "ITM-126", name: "Truffle Parmesan Fries", category: "Snacks", price: 8.0, prep: 8, veg: true, pop: true, desc: "Shoestring fries dusted with parmesan & truffle oil." },
    { itemId: "ITM-127", name: "Loaded Nachos Supreme", category: "Snacks", price: 11.5, prep: 9, veg: true, pop: false, desc: "Tortilla chips, cheddar queso, jalapenos, fresh salsa." },
    { itemId: "ITM-128", name: "Smoked Chicken Panini", category: "Snacks", price: 12.5, prep: 8, veg: false, pop: true, desc: "Pressed ciabatta with pesto, mozzarella & roasted peppers." },
    { itemId: "ITM-129", name: "Sweet Potato Wedges", category: "Snacks", price: 7.5, prep: 8, veg: true, pop: false, desc: "Crispy spiced wedges with chipotle mayo." },
    { itemId: "ITM-130", name: "Caprese Sourdough Toastie", category: "Snacks", price: 10.0, prep: 7, veg: true, pop: false, desc: "Mozzarella, heirloom tomato, basil & olive oil grill." },
];
const CUSTOMERS = [
    { customerId: "CUS-1001", name: "Aarav Sharma", phone: "+1 555-0101", email: "aarav@example.com", consent: "GRANTED", vip: true, visits: 12, spend: 684.5, favs: ["Truffle Mushroom Pasta", "Artisan Flat White"] },
    { customerId: "CUS-1002", name: "Maya Patel", phone: "+1 555-0102", email: "maya@example.com", consent: "GRANTED", vip: true, visits: 9, spend: 512.0, favs: ["Grilled Atlantic Salmon", "Yuzu Mint Sparkler"] },
    { customerId: "CUS-1003", name: "Liam O'Connor", phone: "+1 555-0103", email: "liam@example.com", consent: "GRANTED", vip: false, visits: 6, spend: 289.0, favs: ["Wagyu Beef Smash Burger", "Truffle Parmesan Fries"] },
    { customerId: "CUS-1004", name: "Sophia Chen", phone: "+1 555-0104", email: "sophia@example.com", consent: "GRANTED", vip: true, visits: 14, spend: 842.0, favs: ["Burrata & Heirloom Tomato", "Classic Espresso Tiramisu"] },
    { customerId: "CUS-1005", name: "Noah Williams", phone: "+1 555-0105", email: "noah@example.com", consent: "NOT_ASKED", vip: false, visits: 3, spend: 118.5, favs: ["Wood-Fired Margherita Pizza"] },
    { customerId: "CUS-1006", name: "Ananya Verma", phone: "+1 555-0106", email: "ananya@example.com", consent: "GRANTED", vip: false, visits: 5, spend: 245.0, favs: ["Paneer Tikka Flatbread", "Iced Caramel Macchiato"] },
    { customerId: "CUS-1007", name: "Ethan Brooks", phone: "+1 555-0107", email: "ethan@example.com", consent: "REVOKED", vip: false, visits: 4, spend: 192.0, favs: ["Herb Roasted Half Chicken"] },
    { customerId: "CUS-1008", name: "Olivia Martinez", phone: "+1 555-0108", email: "olivia@example.com", consent: "GRANTED", vip: true, visits: 10, spend: 590.25, favs: ["Spicy Prawns Linguine", "Warm Molten Lava Cake"] },
    { customerId: "CUS-1009", name: "Rohan Mehta", phone: "+1 555-0109", email: "rohan@example.com", consent: "NOT_ASKED", vip: false, visits: 2, spend: 78.0, favs: ["Smoked Chicken Panini"] },
    { customerId: "CUS-1010", name: "Chloe Kim", phone: "+1 555-0110", email: "chloe@example.com", consent: "GRANTED", vip: false, visits: 7, spend: 334.0, favs: ["Mediterranean Quinoa Bowl", "Cold-Pressed Green Glow"] },
    { customerId: "CUS-1011", name: "Lucas Rossi", phone: "+1 555-0111", email: "lucas@example.com", consent: "NOT_ASKED", vip: false, visits: 1, spend: 46.5, favs: ["Wood-Fired Margherita Pizza"] },
    { customerId: "CUS-1012", name: "Priya Nair", phone: "+1 555-0112", email: "priya@example.com", consent: "GRANTED", vip: false, visits: 8, spend: 412.5, favs: ["Crispy Calamari Rings", "Pistachio Rose Croissant"] },
    { customerId: "CUS-1013", name: "Daniel Foster", phone: "+1 555-0113", email: "daniel@example.com", consent: "NOT_ASKED", vip: false, visits: 2, spend: 95.0, favs: ["Truffle Garlic Bread"] },
    { customerId: "CUS-1014", name: "Zara Ali", phone: "+1 555-0114", email: "zara@example.com", consent: "GRANTED", vip: true, visits: 11, spend: 635.75, favs: ["Burnt Basque Cheesecake", "Artisan Flat White"] },
    { customerId: "CUS-1015", name: "Marcus Reed", phone: "+1 555-0115", email: "marcus@example.com", consent: "NOT_ASKED", vip: false, visits: 1, spend: 54.0, favs: ["Wagyu Beef Smash Burger"] },
];
async function seed() {
    await (0, db_1.connectDB)();
    console.log("[Seed] Clearing existing collections...");
    await Promise.all([
        models_1.User.deleteMany({}),
        models_1.Customer.deleteMany({}),
        models_1.CustomerBiometric.deleteMany({}),
        models_1.Table.deleteMany({}),
        models_1.Visit.deleteMany({}),
        models_1.MenuCategory.deleteMany({}),
        models_1.MenuItem.deleteMany({}),
        models_1.Order.deleteMany({}),
        models_1.OrderItem.deleteMany({}),
        models_1.ServiceRequest.deleteMany({}),
        models_1.DetectionEvent.deleteMany({}),
        models_1.Notification.deleteMany({}),
        models_1.RestaurantSettings.deleteMany({}),
        models_1.Counter.deleteMany({}),
        models_1.Branch.deleteMany({}),
        models_1.Bill.deleteMany({}),
        models_1.AuditLog.deleteMany({}),
    ]);
    // Settings
    await models_1.RestaurantSettings.create({ key: "default" });
    // 5 Restaurant Branches (Chain)
    await models_1.Branch.insertMany([
        { branchId: "BR-01", name: "SmartServe Flagship", city: "Downtown", address: "240 Innovation Ave", phone: "+1 555-234-8900" },
        { branchId: "BR-02", name: "SmartServe Riverside", city: "Westbay", address: "18 Riverfront Promenade", phone: "+1 555-234-8901" },
        { branchId: "BR-03", name: "SmartServe Sky Lounge", city: "Midtown", address: "900 Tower Plaza, Floor 12", phone: "+1 555-234-8902" },
        { branchId: "BR-04", name: "SmartServe Garden Café", city: "Eastwood", address: "45 Botanical Way", phone: "+1 555-234-8903" },
        { branchId: "BR-05", name: "SmartServe Express", city: "Tech Park", address: "12 Cyber Hub Gate 2", phone: "+1 555-234-8904" },
    ]);
    // Staff accounts (demo credentials)
    const passwordHash = await bcryptjs_1.default.hash("smartserve123", 10);
    const [adminUser, receptionUser, kitchenUser, waiter1, waiter2] = await models_1.User.insertMany([
        {
            name: "Elena Vance",
            email: "admin@smartserve.ai",
            passwordHash,
            role: "SUPER_ADMIN",
            staffCardId: "ID-101",
            branchId: "BR-01",
            assignedZones: ["All Zones"],
        },
        {
            name: "Nisha Kapoor",
            email: "reception@smartserve.ai",
            passwordHash,
            role: "RECEPTION",
            staffCardId: "ID-102",
            branchId: "BR-01",
            assignedZones: ["Entrance", "Reception"],
        },
        {
            name: "Chef Marco Bellini",
            email: "kitchen@smartserve.ai",
            passwordHash,
            role: "KITCHEN",
            staffCardId: "ID-103",
            branchId: "BR-01",
            assignedZones: ["Main Kitchen"],
        },
        {
            name: "Sam Rivera",
            email: "waiter@smartserve.ai",
            passwordHash,
            role: "WAITER",
            staffCardId: "ID-104",
            branchId: "BR-01",
            assignedZones: ["Main Hall", "Window"],
        },
        {
            name: "Aisha Khan",
            email: "waiter2@smartserve.ai",
            passwordHash,
            role: "WAITER",
            staffCardId: "ID-105",
            branchId: "BR-02",
            assignedZones: ["Patio", "Lounge"],
        },
    ]);
    // Categories
    const categoryDocs = await models_1.MenuCategory.insertMany(CATEGORIES);
    const catMap = new Map(categoryDocs.map((c) => [c.name, c._id]));
    // 30 Menu Items
    const menuDocs = await models_1.MenuItem.insertMany(MENU_ITEMS.map((m) => ({
        itemId: m.itemId,
        name: m.name,
        description: m.desc,
        category: catMap.get(m.category),
        categoryName: m.category,
        price: m.price,
        available: true,
        prepTimeMinutes: m.prep,
        ingredients: [],
        tags: m.pop ? ["Popular"] : [],
        isVegetarian: m.veg,
        isPopular: m.pop,
    })));
    // 20 Tables across 4 zones
    const zones = ["Main Hall", "Window", "Patio", "Lounge"];
    const tableInputs = Array.from({ length: 20 }, (_, i) => {
        const num = i + 1;
        const zoneIndex = Math.floor(i / 5);
        const col = i % 5;
        const capacity = num % 5 === 0 ? 6 : num % 3 === 0 ? 4 : 2;
        const status = num === 1 || num === 4 || num === 7 || num === 12 || num === 16
            ? "OCCUPIED"
            : num === 9 || num === 15
                ? "RESERVED"
                : num === 18
                    ? "CLEANING"
                    : "AVAILABLE";
        return {
            tableId: `T-${String(num).padStart(2, "0")}`,
            name: `Table ${num}`,
            capacity,
            zone: zones[zoneIndex],
            status,
            floorPosition: { x: 80 + col * 150, y: 80 + zoneIndex * 120 },
            shape: capacity >= 6 ? "rect" : capacity === 4 ? "square" : "round",
            assignedWaiter: zoneIndex < 2 ? waiter1._id : waiter2._id,
            cameraZone: zones[zoneIndex],
        };
    });
    const tableDocs = await models_1.Table.insertMany(tableInputs);
    const tableMap = new Map(tableDocs.map((t) => [t.tableId, t]));
    // 15 Customers + encrypted biometric templates for consented guests
    const now = new Date();
    const customerDocs = await models_1.Customer.insertMany(CUSTOMERS.map((c, idx) => ({
        customerId: c.customerId,
        name: c.name,
        phone: c.phone,
        email: c.email,
        consentStatus: c.consent,
        consentUpdatedAt: new Date(now.getTime() - idx * 86400000),
        biometricEnrolled: c.consent === "GRANTED",
        qrCodeToken: `QR-${c.customerId}-${crypto_1.default.randomBytes(3).toString("hex").toUpperCase()}`,
        totalVisits: c.visits,
        totalSpending: c.spend,
        favouriteDishes: c.favs,
        lastVisitDate: new Date(now.getTime() - idx * 43200000),
        isVip: c.vip,
    })));
    for (const c of customerDocs) {
        if (c.consentStatus === "GRANTED") {
            const demoEmbedding = Array.from({ length: 16 }, (_, k) => Number((Math.sin(k + c.customerId.charCodeAt(7)) * 0.5 + 0.5).toFixed(4)));
            const encrypted = (0, biometricCrypto_1.encryptEmbedding)(demoEmbedding);
            await models_1.CustomerBiometric.create({
                customer: c._id,
                customerId: c.customerId,
                ...encrypted,
                consentTimestamp: c.consentUpdatedAt || now,
                active: true,
            });
        }
    }
    // Create active visits for occupied tables
    const activeTableIds = ["T-01", "T-04", "T-07", "T-12", "T-16"];
    let orderCounter = 5001;
    let visitCounter = 1;
    const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
    for (let i = 0; i < activeTableIds.length; i++) {
        const tId = activeTableIds[i];
        const table = tableMap.get(tId);
        const customer = customerDocs[i];
        const arrivedAt = new Date(now.getTime() - (25 + i * 12) * 60000);
        const visit = await models_1.Visit.create({
            visitId: `VIS-${dateStr}-${String(visitCounter++).padStart(3, "0")}`,
            customer: customer._id,
            customerId: customer.customerId,
            guestName: customer.name,
            partySize: Math.min(table.capacity, 2 + (i % 3)),
            table: table._id,
            tableId: table.tableId,
            status: i === 0 ? "SEATED" : "DINING",
            source: i % 2 === 0 ? "AI_CAMERA" : "WALK_IN",
            isReturning: true,
            arrivalTime: arrivedAt,
            seatedAt: new Date(arrivedAt.getTime() + 4 * 60000),
            waitTimeMinutes: 4,
        });
        table.currentVisit = visit._id;
        await table.save();
        // Create an active order on tables T-01..T-16 with different KDS statuses
        const kdsStatuses = ["CONFIRMED", "PREPARING", "READY", "CONFIRMED", "SERVED"];
        const pickItems = [menuDocs[(i * 3) % menuDocs.length], menuDocs[(i * 5 + 2) % menuDocs.length]];
        const subtotal = Number(pickItems.reduce((s, d) => s + d.price, 0).toFixed(2));
        const tax = Number((subtotal * 0.085).toFixed(2));
        const total = Number((subtotal + tax).toFixed(2));
        const order = await models_1.Order.create({
            orderId: `ORD-${orderCounter++}`,
            customer: customer._id,
            customerId: customer.customerId,
            visit: visit._id,
            visitId: visit.visitId,
            table: table._id,
            tableId: table.tableId,
            status: kdsStatuses[i],
            subtotal,
            discount: 0,
            tax,
            total,
            specialInstructions: i === 1 ? "No garlic on the side please" : undefined,
            confirmedAt: new Date(arrivedAt.getTime() + 6 * 60000),
            preparingAt: i >= 1 ? new Date(arrivedAt.getTime() + 8 * 60000) : undefined,
            readyAt: i === 2 || i === 4 ? new Date(arrivedAt.getTime() + 18 * 60000) : undefined,
            prepDurationMinutes: i === 2 || i === 4 ? 10 : undefined,
            createdAt: new Date(arrivedAt.getTime() + 6 * 60000),
        });
        await models_1.OrderItem.insertMany(pickItems.map((m) => ({
            order: order._id,
            orderId: order.orderId,
            menuItem: m._id,
            itemId: m.itemId,
            name: m.name,
            categoryName: m.categoryName,
            unitPrice: m.price,
            quantity: 1,
            lineTotal: m.price,
        })));
        visit.totalBill = total;
        await visit.save();
    }
    // Create 28 historical closed visits & orders over the last 14 days for rich analytics
    for (let d = 0; d < 14; d++) {
        const ordersPerDay = d === 0 ? 4 : 2 + (d % 3);
        for (let j = 0; j < ordersPerDay; j++) {
            const cust = customerDocs[(d * 3 + j) % customerDocs.length];
            const tbl = tableDocs[(d + j * 2) % tableDocs.length];
            const ts = new Date(now.getTime() - d * 86400000 - (j + 1) * 3600000);
            const visit = await models_1.Visit.create({
                visitId: `VIS-HIST-${String(d).padStart(2, "0")}-${String(j + 1).padStart(3, "0")}`,
                customer: cust._id,
                customerId: cust.customerId,
                guestName: cust.name,
                partySize: 2 + (j % 3),
                table: tbl._id,
                tableId: tbl.tableId,
                status: "CLOSED",
                source: j % 2 === 0 ? "AI_CAMERA" : "WALK_IN",
                isReturning: j % 3 !== 0,
                arrivalTime: ts,
                seatedAt: new Date(ts.getTime() + (3 + (j % 6)) * 60000),
                closedAt: new Date(ts.getTime() + 55 * 60000),
                waitTimeMinutes: 3 + (j % 6),
                durationMinutes: 55,
            });
            const d1 = menuDocs[(d * 2 + j) % menuDocs.length];
            const d2 = menuDocs[(d * 3 + j + 7) % menuDocs.length];
            const d3 = menuDocs[(d + j * 4 + 14) % menuDocs.length];
            const selected = [d1, d2, d3];
            const subtotal = Number(selected.reduce((s, x) => s + x.price, 0).toFixed(2));
            const tax = Number((subtotal * 0.085).toFixed(2));
            const total = Number((subtotal + tax).toFixed(2));
            const ord = await models_1.Order.create({
                orderId: `ORD-${orderCounter++}`,
                customer: cust._id,
                customerId: cust.customerId,
                visit: visit._id,
                visitId: visit.visitId,
                table: tbl._id,
                tableId: tbl.tableId,
                status: "COMPLETED",
                subtotal,
                discount: 0,
                tax,
                total,
                confirmedAt: ts,
                preparingAt: new Date(ts.getTime() + 2 * 60000),
                readyAt: new Date(ts.getTime() + (11 + (j % 8)) * 60000),
                servedAt: new Date(ts.getTime() + (13 + (j % 8)) * 60000),
                completedAt: new Date(ts.getTime() + 50 * 60000),
                prepDurationMinutes: 9 + (j % 8),
                createdAt: ts,
                updatedAt: ts,
            });
            await models_1.OrderItem.insertMany(selected.map((m, idx) => ({
                order: ord._id,
                orderId: ord.orderId,
                menuItem: m._id,
                itemId: m.itemId,
                name: m.name,
                categoryName: m.categoryName,
                unitPrice: m.price,
                quantity: idx === 0 ? 2 : 1,
                lineTotal: Number((m.price * (idx === 0 ? 2 : 1)).toFixed(2)),
                createdAt: ts,
            })));
            visit.totalBill = total;
            await visit.save();
        }
    }
    // Waiting queue visit
    await models_1.Visit.create({
        visitId: `VIS-${dateStr}-${String(visitCounter++).padStart(3, "0")}`,
        customer: customerDocs[5]._id,
        customerId: customerDocs[5].customerId,
        guestName: customerDocs[5].name,
        partySize: 3,
        status: "WAITING",
        source: "AI_CAMERA",
        isReturning: true,
        arrivalTime: new Date(now.getTime() - 7 * 60000),
    });
    // Detection events today for hourly traffic chart
    const detectionEvents = [];
    for (let h = 9; h <= 20; h++) {
        const count = h >= 12 && h <= 14 ? 5 : h >= 18 && h <= 20 ? 6 : 2;
        for (let k = 0; k < count; k++) {
            const ts = new Date(now);
            ts.setHours(h, k * 8, 0, 0);
            if (ts.getTime() <= now.getTime() + 3600000) {
                detectionEvents.push({
                    eventType: "PERSON_ENTRY",
                    trackingId: `TRK-${h}${k}${Math.floor(10 + Math.random() * 89)}`,
                    cameraId: "CAM-ENTRANCE-01",
                    cameraZone: "Main Entrance",
                    confidence: 0.91,
                    direction: "IN",
                    isSimulated: true,
                    detectedAt: ts,
                });
            }
        }
    }
    await models_1.DetectionEvent.insertMany(detectionEvents);
    // Sample Service Requests
    await models_1.ServiceRequest.insertMany([
        {
            requestId: "REQ-3001",
            customer: customerDocs[1]._id,
            customerId: customerDocs[1].customerId,
            table: tableMap.get("T-04")._id,
            tableId: "T-04",
            gestureType: "WAVING",
            confidence: 0.91,
            source: "DEMO",
            status: "PENDING",
            detectedAt: new Date(now.getTime() - 2 * 60000),
        },
        {
            requestId: "REQ-3002",
            customer: customerDocs[2]._id,
            customerId: customerDocs[2].customerId,
            table: tableMap.get("T-07")._id,
            tableId: "T-07",
            gestureType: "RAISED_HAND",
            confidence: 0.87,
            source: "DEMO",
            status: "ACKNOWLEDGED",
            assignedStaff: waiter1._id,
            assignedStaffName: waiter1.name,
            detectedAt: new Date(now.getTime() - 12 * 60000),
            acknowledgedAt: new Date(now.getTime() - 11 * 60000),
            responseTimeSeconds: 42,
        },
        {
            requestId: "REQ-3003",
            customer: customerDocs[3]._id,
            customerId: customerDocs[3].customerId,
            table: tableMap.get("T-12")._id,
            tableId: "T-12",
            gestureType: "THUMBS_UP",
            confidence: 0.95,
            source: "DEMO",
            status: "COMPLETED",
            assignedStaff: waiter2._id,
            assignedStaffName: waiter2.name,
            detectedAt: new Date(now.getTime() - 25 * 60000),
            acknowledgedAt: new Date(now.getTime() - 24 * 60000),
            completedAt: new Date(now.getTime() - 22 * 60000),
            responseTimeSeconds: 30,
        },
    ]);
    // Seed Notifications
    await models_1.Notification.insertMany([
        {
            title: "Customer Needs Assistance — T-04",
            message: "Table T-04 (CUS-1002) • Detected Gesture: WAVING",
            category: "SERVICE_REQUEST",
            severity: "urgent",
            targetRoles: ["WAITER", "RECEPTION", "SUPER_ADMIN"],
            isSimulated: true,
        },
        {
            title: "Returning Customer Arrived",
            message: "Aarav Sharma (CUS-1001) • 12 past visits • Fav: Truffle Mushroom Pasta",
            category: "RETURNING_CUSTOMER",
            severity: "success",
            targetRoles: ["RECEPTION", "SUPER_ADMIN"],
            isSimulated: true,
        },
        {
            title: "Order Ready: ORD-5003",
            message: "Table T-07 order is ready for pickup and serving!",
            category: "ORDER_READY",
            severity: "success",
            targetRoles: ["WAITER", "RECEPTION", "SUPER_ADMIN"],
            isSimulated: true,
        },
    ]);
    // Initialize atomic counters above seeded values
    await models_1.Counter.insertMany([
        { _id: "customer", seq: 1015 },
        { _id: "order", seq: orderCounter - 1 },
        { _id: "service_request", seq: 3003 },
        { _id: "menu_item", seq: 130 },
        { _id: "bill", seq: 7000 },
        { _id: `visit-${dateStr}`, seq: visitCounter - 1 },
    ]);
    console.log("[Seed] SmartServe AI database seeded successfully!");
    console.log("  Users:    5 (admin, reception, kitchen, waiter, waiter2) — password: smartserve123");
    console.log("  Tables:   20");
    console.log("  Menu:     30 items across 5 categories");
    console.log("  Customers:15");
    console.log("  Orders:  ", orderCounter - 5001);
    void adminUser;
    void receptionUser;
    void kitchenUser;
    await (0, db_1.disconnectDB)();
}
seed().catch((err) => {
    console.error("[Seed Error]", err);
    process.exit(1);
});
