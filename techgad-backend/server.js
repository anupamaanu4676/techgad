
// File: server.js

const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'techgad-secret-key';

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// In-memory storage (replace with actual database)
let products = [
    {
        id: 1,
        name: 'iPhone 15 Pro Max',
        price: 1199,
        category: 'smartphones',
        description: 'Latest flagship with titanium design',
        image: '/images/iphone15.jpg',
        stock: 50,
        rating: 4.8,
        reviews: 156
    },
    {
        id: 2,
        name: 'MacBook Pro M3',
        price: 1599,
        category: 'laptops',
        description: 'Professional laptop with M3 chip',
        image: '/images/macbook-m3.jpg',
        stock: 25,
        rating: 4.9,
        reviews: 89
    },
    {
        id: 3,
        name: 'Gaming Console Pro',
        price: 499,
        category: 'gaming',
        description: 'Next-gen gaming experience',
        image: '/images/console.jpg',
        stock: 30,
        rating: 4.7,
        reviews: 234
    },
    {
        id: 4,
        name: 'Smart Watch Ultra',
        price: 399,
        category: 'wearables',
        description: 'Advanced health & fitness tracking',
        image: '/images/smartwatch.jpg',
        stock: 40,
        rating: 4.6,
        reviews: 78
    },
    {
        id: 5,
        name: 'Wireless Headphones',
        price: 299,
        category: 'audio',
        description: 'Premium noise cancellation',
        image: '/images/headphones.jpg',
        stock: 60,
        rating: 4.5,
        reviews: 167
    }
];

let users = [];
let orders = [];
let cart = [];

// Authentication middleware
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    
    if (!token) {
        return res.status(401).json({ error: 'Access token required' });
    }
    
    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({ error: 'Invalid token' });
        }
        req.user = user;
        next();
    });
};

// Routes

// ===== PRODUCT ROUTES =====
// Get all products
app.get('/api/products', (req, res) => {
    const { category, search, sort, limit } = req.query;
    let filteredProducts = [...products];
    
    // Filter by category
    if (category) {
        filteredProducts = filteredProducts.filter(p => p.category === category);
    }
    
    // Search functionality
    if (search) {
        filteredProducts = filteredProducts.filter(p => 
            p.name.toLowerCase().includes(search.toLowerCase()) ||
            p.description.toLowerCase().includes(search.toLowerCase())
        );
    }
    
    // Sort products
    if (sort) {
        switch (sort) {
            case 'price-low':
                filteredProducts.sort((a, b) => a.price - b.price);
                break;
            case 'price-high':
                filteredProducts.sort((a, b) => b.price - a.price);
                break;
            case 'rating':
                filteredProducts.sort((a, b) => b.rating - a.rating);
                break;
            case 'name':
                filteredProducts.sort((a, b) => a.name.localeCompare(b.name));
                break;
        }
    }
    
    // Limit results
    if (limit) {
        filteredProducts = filteredProducts.slice(0, parseInt(limit));
    }
    
    res.json({
        success: true,
        data: filteredProducts,
        total: filteredProducts.length
    });
});

// Get single product
app.get('/api/products/:id', (req, res) => {
    const product = products.find(p => p.id === parseInt(req.params.id));
    if (!product) {
        return res.status(404).json({ error: 'Product not found' });
    }
    res.json({ success: true, data: product });
});

// Get product categories
app.get('/api/categories', (req, res) => {
    const categories = [...new Set(products.map(p => p.category))];
    res.json({ success: true, data: categories });
});

// ===== USER ROUTES =====
// Register user
app.post('/api/auth/register', async (req, res) => {
    try {
        const { name, email, password } = req.body;
        
        // Validation
        if (!name || !email || !password) {
            return res.status(400).json({ error: 'All fields are required' });
        }
        
        // Check if user exists
        const existingUser = users.find(u => u.email === email);
        if (existingUser) {
            return res.status(400).json({ error: 'User already exists' });
        }
        
        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);
        
        // Create user
        const user = {
            id: users.length + 1,
            name,
            email,
            password: hashedPassword,
            createdAt: new Date(),
            isAdmin: false
        };
        
        users.push(user);
        
        // Generate token
        const token = jwt.sign(
            { userId: user.id, email: user.email },
            JWT_SECRET,
            { expiresIn: '24h' }
        );
        
        res.status(201).json({
            success: true,
            message: 'User registered successfully',
            token,
            user: { id: user.id, name: user.name, email: user.email }
        });
        
    } catch (error) {
        res.status(500).json({ error: 'Server error' });
    }
});

// Login user
app.post('/api/auth/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        
        // Find user
        const user = users.find(u => u.email === email);
        if (!user) {
            return res.status(400).json({ error: 'Invalid credentials' });
        }
        
        // Check password
        const isValidPassword = await bcrypt.compare(password, user.password);
        if (!isValidPassword) {
            return res.status(400).json({ error: 'Invalid credentials' });
        }
        
        // Generate token
        const token = jwt.sign(
            { userId: user.id, email: user.email },
            JWT_SECRET,
            { expiresIn: '24h' }
        );
        
        res.json({
            success: true,
            message: 'Login successful',
            token,
            user: { id: user.id, name: user.name, email: user.email }
        });
        
    } catch (error) {
        res.status(500).json({ error: 'Server error' });
    }
});

// ===== CART ROUTES =====
// Get cart
app.get('/api/cart', authenticateToken, (req, res) => {
    const userCart = cart.filter(item => item.userId === req.user.userId);
    const cartWithProducts = userCart.map(item => {
        const product = products.find(p => p.id === item.productId);
        return {
            ...item,
            product: product
        };
    });
    
    res.json({ success: true, data: cartWithProducts });
});

// Add to cart
app.post('/api/cart', authenticateToken, (req, res) => {
    const { productId, quantity = 1 } = req.body;
    const userId = req.user.userId;
    
    // Check if product exists
    const product = products.find(p => p.id === productId);
    if (!product) {
        return res.status(404).json({ error: 'Product not found' });
    }
    
    // Check stock
    if (product.stock < quantity) {
        return res.status(400).json({ error: 'Insufficient stock' });
    }
    
    // Check if item already in cart
    const existingItem = cart.find(item => 
        item.userId === userId && item.productId === productId
    );
    
    if (existingItem) {
        existingItem.quantity += quantity;
    } else {
        cart.push({
            id: cart.length + 1,
            userId,
            productId,
            quantity,
            addedAt: new Date()
        });
    }
    
    res.json({ success: true, message: 'Item added to cart' });
});

// Update cart item
app.put('/api/cart/:id', authenticateToken, (req, res) => {
    const { quantity } = req.body;
    const cartItem = cart.find(item => 
        item.id === parseInt(req.params.id) && item.userId === req.user.userId
    );
    
    if (!cartItem) {
        return res.status(404).json({ error: 'Cart item not found' });
    }
    
    if (quantity <= 0) {
        // Remove item
        const index = cart.indexOf(cartItem);
        cart.splice(index, 1);
    } else {
        cartItem.quantity = quantity;
    }
    
    res.json({ success: true, message: 'Cart updated' });
});

// Remove from cart
app.delete('/api/cart/:id', authenticateToken, (req, res) => {
    const cartItem = cart.find(item => 
        item.id === parseInt(req.params.id) && item.userId === req.user.userId
    );
    
    if (!cartItem) {
        return res.status(404).json({ error: 'Cart item not found' });
    }
    
    const index = cart.indexOf(cartItem);
    cart.splice(index, 1);
    
    res.json({ success: true, message: 'Item removed from cart' });
});

// ===== ORDER ROUTES =====
// Create order
app.post('/api/orders', authenticateToken, (req, res) => {
    const { shippingAddress, paymentMethod } = req.body;
    const userId = req.user.userId;
    
    // Get user's cart
    const userCart = cart.filter(item => item.userId === userId);
    if (userCart.length === 0) {
        return res.status(400).json({ error: 'Cart is empty' });
    }
    
    // Calculate total
    let total = 0;
    const orderItems = userCart.map(item => {
        const product = products.find(p => p.id === item.productId);
        const itemTotal = product.price * item.quantity;
        total += itemTotal;
        
        return {
            productId: item.productId,
            name: product.name,
            price: product.price,
            quantity: item.quantity,
            total: itemTotal
        };
    });
    
    // Create order
    const order = {
        id: orders.length + 1,
        userId,
        items: orderItems,
        total,
        shippingAddress,
        paymentMethod,
        status: 'pending',
        createdAt: new Date()
    };
    
    orders.push(order);
    
    // Clear user's cart
    cart = cart.filter(item => item.userId !== userId);
    
    // Update product stock
    orderItems.forEach(item => {
        const product = products.find(p => p.id === item.productId);
        if (product) {
            product.stock -= item.quantity;
        }
    });
    
    res.status(201).json({
        success: true,
        message: 'Order placed successfully',
        data: order
    });
});

// Get user orders
app.get('/api/orders', authenticateToken, (req, res) => {
    const userOrders = orders.filter(order => order.userId === req.user.userId);
    res.json({ success: true, data: userOrders });
});

// Get single order
app.get('/api/orders/:id', authenticateToken, (req, res) => {
    const order = orders.find(o => 
        o.id === parseInt(req.params.id) && o.userId === req.user.userId
    );
    
    if (!order) {
        return res.status(404).json({ error: 'Order not found' });
    }
    
    res.json({ success: true, data: order });
});

// ===== NEWSLETTER ROUTE =====
app.post('/api/newsletter', (req, res) => {
    const { email } = req.body;
    
    if (!email || !email.includes('@')) {
        return res.status(400).json({ error: 'Valid email required' });
    }
    
    // Here you would typically save to database and send welcome email
    console.log(`Newsletter subscription: ${email}`);
    
    res.json({ 
        success: true, 
        message: 'Successfully subscribed to newsletter!' 
    });
});

// ===== ADMIN ROUTES =====
// Add new product (admin only)
app.post('/api/admin/products', authenticateToken, (req, res) => {
    // Add admin check here
    const { name, price, category, description, stock } = req.body;
    
    const newProduct = {
        id: products.length + 1,
        name,
        price,
        category,
        description,
        stock,
        image: '/images/placeholder.jpg',
        rating: 0,
        reviews: 0,
        createdAt: new Date()
    };
    
    products.push(newProduct);
    
    res.status(201).json({
        success: true,
        message: 'Product added successfully',
        data: newProduct
    });
});

// Update product
app.put('/api/admin/products/:id', authenticateToken, (req, res) => {
    const productIndex = products.findIndex(p => p.id === parseInt(req.params.id));
    if (productIndex === -1) {
        return res.status(404).json({ error: 'Product not found' });
    }
    
    products[productIndex] = { ...products[productIndex], ...req.body };
    
    res.json({
        success: true,
        message: 'Product updated successfully',
        data: products[productIndex]
    });
});

// Delete product
app.delete('/api/admin/products/:id', authenticateToken, (req, res) => {
    const productIndex = products.findIndex(p => p.id === parseInt(req.params.id));
    if (productIndex === -1) {
        return res.status(404).json({ error: 'Product not found' });
    }
    
    products.splice(productIndex, 1);
    res.json({ success: true, message: 'Product deleted successfully' });
});

// Get all orders (admin)
app.get('/api/admin/orders', authenticateToken, (req, res) => {
    // Add admin check here
    res.json({ success: true, data: orders });
});

// ===== ANALYTICS ROUTES =====
app.get('/api/analytics/dashboard', authenticateToken, (req, res) => {
    const totalProducts = products.length;
    const totalOrders = orders.length;
    const totalRevenue = orders.reduce((sum, order) => sum + order.total, 0);
    const totalUsers = users.length;
    
    // Best selling products
    const productSales = {};
    orders.forEach(order => {
        order.items.forEach(item => {
            productSales[item.productId] = (productSales[item.productId] || 0) + item.quantity;
        });
    });
    
    const bestSellers = Object.entries(productSales)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([productId, sales]) => {
            const product = products.find(p => p.id === parseInt(productId));
            return { product: product.name, sales };
        });
    
    res.json({
        success: true,
        data: {
            totalProducts,
            totalOrders,
            totalRevenue,
            totalUsers,
            bestSellers
        }
    });
});

// ===== PAYMENT SIMULATION =====
app.post('/api/payment/process', authenticateToken, (req, res) => {
    const { orderId, paymentMethod, cardDetails } = req.body;
    
    // Simulate payment processing
    setTimeout(() => {
        const order = orders.find(o => o.id === orderId && o.userId === req.user.userId);
        if (order) {
            order.status = 'paid';
            order.paymentDate = new Date();
        }
        
        res.json({
            success: true,
            message: 'Payment processed successfully',
            transactionId: `TXN${Date.now()}`
        });
    }, 2000); // Simulate processing time
});

// ===== REVIEWS ROUTES =====
app.post('/api/products/:id/reviews', authenticateToken, (req, res) => {
    const { rating, comment } = req.body;
    const productId = parseInt(req.params.id);
    
    if (rating < 1 || rating > 5) {
        return res.status(400).json({ error: 'Rating must be between 1 and 5' });
    }
    
    // Here you would save review to database
    const review = {
        id: Date.now(),
        productId,
        userId: req.user.userId,
        rating,
        comment,
        createdAt: new Date()
    };
    
    res.status(201).json({
        success: true,
        message: 'Review added successfully',
        data: review
    });
});

// ===== SEARCH ROUTE =====
app.get('/api/search', (req, res) => {
    const { q } = req.query;
    
    if (!q) {
        return res.status(400).json({ error: 'Search query required' });
    }
    
    const results = products.filter(product =>
        product.name.toLowerCase().includes(q.toLowerCase()) ||
        product.description.toLowerCase().includes(q.toLowerCase()) ||
        product.category.toLowerCase().includes(q.toLowerCase())
    );
    
    res.json({
        success: true,
        query: q,
        data: results,
        total: results.length
    });
});

// ===== FILE UPLOAD =====
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, 'public/images/')
    },
    filename: function (req, file, cb) {
        cb(null, Date.now() + path.extname(file.originalname))
    }
});

const upload = multer({ storage: storage });

app.post('/api/upload', upload.single('image'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
    }
    
    res.json({
        success: true,
        message: 'File uploaded successfully',
        filename: req.file.filename,
        path: `/images/${req.file.filename}`
    });
});

// ===== ERROR HANDLING =====
app.use((req, res) => {
    res.status(404).json({ error: 'Route not found' });
});

app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ error: 'Something went wrong!' });
});

// Start server
app.listen(PORT, () => {
    console.log(`🚀 TechGad Backend API running on port ${PORT}`);
    console.log(`📱 API Documentation:`);
    console.log(`   GET  /api/products - Get all products`);
    console.log(`   GET  /api/products/:id - Get single product`);
    console.log(`   POST /api/auth/register - Register user`);
    console.log(`   POST /api/auth/login - Login user`);
    console.log(`   GET  /api/cart - Get cart items`);
    console.log(`   POST /api/cart - Add to cart`);
    console.log(`   POST /api/orders - Create order`);
    console.log(`   GET  /api/search?q=query - Search products`);
    console.log(`   POST /api/newsletter - Subscribe to newsletter`);
});

// Export for testing
module.exports = app;