const { Client } = require('pg');
require('dotenv').config();

const dbConfig = {
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  database: 'postgres', // Connect to default DB first to create our target DB
};

const targetDb = process.env.DB_NAME || 'food_ordering';

async function initDb() {
  console.log('Connecting to default postgres database...');
  let client = new Client(dbConfig);
  try {
    await client.connect();
    
    // Check if target database exists
    const res = await client.query(`SELECT 1 FROM pg_database WHERE datname = $1`, [targetDb]);
    
    if (res.rowCount === 0) {
      console.log(`Database "${targetDb}" does not exist. Creating it...`);
      await client.query(`CREATE DATABASE ${targetDb}`);
      console.log(`✅ Database "${targetDb}" created successfully.`);
    } else {
      console.log(`✅ Database "${targetDb}" already exists.`);
    }
  } catch (err) {
    console.error('❌ Error setting up database:', err);
    process.exit(1);
  } finally {
    await client.end();
  }

  console.log(`\nConnecting to "${targetDb}" database to run schemas...`);
  dbConfig.database = targetDb;
  client = new Client(dbConfig);

  try {
    await client.connect();

    // 1. Create Users Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        user_id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        email VARCHAR(100) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);
    console.log('✅ users table ready.');

    // 2. Create Restaurants Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS restaurants (
        restaurant_id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        image_url VARCHAR(255),
        cuisine VARCHAR(50),
        rating NUMERIC(3, 1),
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);
    console.log('✅ restaurants table ready.');

    // 3. Create Menu Items Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS menu_items (
        item_id SERIAL PRIMARY KEY,
        restaurant_id INTEGER REFERENCES restaurants(restaurant_id) ON DELETE CASCADE,
        name VARCHAR(100) NOT NULL,
        description TEXT,
        price NUMERIC(10, 2) NOT NULL,
        image_url VARCHAR(255),
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);
    console.log('✅ menu_items table ready.');

    // 4. Create Orders Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS orders (
        order_id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(user_id) ON DELETE CASCADE,
        total_amount NUMERIC(10, 2) NOT NULL,
        status VARCHAR(20) DEFAULT 'placed',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);
    console.log('✅ orders table ready.');

    // 5. Create Order Items Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS order_items (
        order_item_id SERIAL PRIMARY KEY,
        order_id INTEGER REFERENCES orders(order_id) ON DELETE CASCADE,
        item_id INTEGER REFERENCES menu_items(item_id) ON DELETE CASCADE,
        quantity INTEGER NOT NULL DEFAULT 1
      );
    `);
    console.log('✅ order_items table ready.');

    // Check if restaurants have data
    const rRes = await client.query('SELECT COUNT(*) FROM restaurants');
    if (parseInt(rRes.rows[0].count) === 0) {
      console.log('No restaurants found. Seeding initial data...');

      const insertRestaurant = await client.query(`
        INSERT INTO restaurants (name, image_url, cuisine, rating) 
        VALUES 
          ('Pizza Palace', 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?q=80&w=2669&auto=format&fit=crop', 'Italian', 4.5),
          ('Burger Joint', 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?q=80&w=2799&auto=format&fit=crop', 'American', 4.2),
          ('Sushi Sushi', 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?q=80&w=2940&auto=format&fit=crop', 'Japanese', 4.8)
        RETURNING restaurant_id;
      `);

      const r1 = insertRestaurant.rows[0].restaurant_id;
      const r2 = insertRestaurant.rows[1].restaurant_id;
      const r3 = insertRestaurant.rows[2].restaurant_id;

      await client.query(`
        INSERT INTO menu_items (restaurant_id, name, description, price, image_url)
        VALUES
          ($1, 'Margherita Pizza', 'Classic cheese and tomato', 12.99, 'https://images.unsplash.com/photo-1604068549290-dea0e4a30536?w=600&auto=format&fit=crop'),
          ($1, 'Pepperoni Pizza', 'With lots of pepperoni', 14.99, 'https://images.unsplash.com/photo-1628840042765-356cda07504e?w=600&auto=format&fit=crop'),
          ($1, 'Garlic Bread', 'Crispy toasted garlic bread', 5.99, 'https://images.unsplash.com/photo-1573140247632-f8fd74997d5c?w=600&auto=format&fit=crop'),
          ($2, 'Cheeseburger', 'Beef patty with cheddar cheese', 8.99, 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600&auto=format&fit=crop'),
          ($2, 'Double Burger', 'Two beef patties', 11.99, 'https://images.unsplash.com/photo-1586816001966-79b736744398?w=600&auto=format&fit=crop'),
          ($2, 'Fries', 'Golden crispy fries', 3.99, 'https://images.unsplash.com/photo-1573059224875-f1404306b3e2?w=600&auto=format&fit=crop'),
          ($3, 'California Roll', 'Crab, avocado, cucumber', 7.99, 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=600&auto=format&fit=crop'),
          ($3, 'Spicy Tuna Roll', 'Tuna with spicy mayo', 8.99, 'https://images.unsplash.com/photo-1615361200141-f45040f367be?w=600&auto=format&fit=crop')
      `, [r1, r2, r3]);
      
      console.log('✅ Seed data successfully added.');
    } else {
      console.log('✅ Seed data already exists.');
    }

  } catch (err) {
    console.error('❌ Error executing schemas:', err.message);
  } finally {
    await client.end();
    console.log('\n✅ Database initialization complete.');
  }
}

initDb();
