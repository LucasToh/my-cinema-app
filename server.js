const express = require('express');
const mysql = require('mysql2');
const path = require('path');
const app = express();

app.use(express.json());
app.use(express.static('public'));

// MySQL Connection (XAMPP Default)
const db = mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: '',
    database: 'tsc_cinema'
});

db.connect(err => {
    if (err) console.error("Database Connection Failed ❌: Check XAMPP!", err);
    else console.log("Connected to XAMPP MySQL! ✅");
});

// Auth Route
app.post('/api/auth', (req, res) => {
    const { email, password } = req.body;
    db.query('SELECT * FROM users WHERE email = ?', [email], (err, results) => {
        if (err) return res.status(500).json({ message: "DB Error" });
        if (results.length > 0 && results[0].password === password) {
            res.json({ message: "Success", user: results[0] });
        } else {
            const role = email.toLowerCase().includes('admin') ? 'Admin' : 'User';
            db.query('INSERT INTO users (email, password, role) VALUES (?, ?, ?)', [email, password, role], (err, result) => {
                res.json({ message: "Account created", user: { email, role, id: result.insertId } });
            });
        }
    });
});

// Booking Route (Captures Movie Time, Genre, and Card Info)
app.post('/api/booking', (req, res) => {
    const { user_email, movie, genre, time, seats, price, method, card_info } = req.body;
    const sql = 'INSERT INTO tickets (user_email, movie_title, genre, movie_time, seats, price, payment_method, card_info) VALUES (?, ?, ?, ?, ?, ?, ?, ?)';
    db.query(sql, [user_email, movie, genre, time, JSON.stringify(seats), price, method, card_info || 'N/A'], (err) => {
        if (err) {
            console.error("MySQL Error:", err.message);
            return res.status(500).json({ message: "Booking failed in MySQL" });
        }
        res.json({ message: "Success" });
    });
});

// History Route for Journey Dashboard
app.get('/api/history/:email', (req, res) => {
    db.query('SELECT *, DAYNAME(booking_date) as weekday FROM tickets WHERE user_email = ? ORDER BY booking_date DESC', [req.params.email], (err, results) => {
        if (err) return res.status(500).json({ message: "Error" });
        res.json(results);
    });
});

app.listen(3000, () => console.log("Server: http://localhost:3000 🚀"));