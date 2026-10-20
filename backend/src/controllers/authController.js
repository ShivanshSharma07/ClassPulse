import bcrypt from 'bcryptjs';
import { classpulseStore } from '../store/classpulseStore.js';
import { generateToken } from '../middleware/auth.js';

export async function register(req, res) {
  try {
    const { name, email, password, role, roll_no, department } = req.body;

    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ success: false, error: 'Full name is required (minimum 2 characters).' });
      return;
    }

    if (!email || typeof email !== 'string' || !email.includes('@')) {
      res.status(400).json({ success: false, error: 'A valid email address is required.' });
      return;
    }

    if (!password || typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ success: false, error: 'Password must be at least 6 characters long.' });
      return;
    }

    if (role && role !== 'student') {
      res.status(403).json({
        success: false,
        error: 'Teacher accounts cannot be registered publicly. They must be provisioned by the academic administration.',
      });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = classpulseStore.findUserByEmail(normalizedEmail);
    if (existingUser) {
      res.status(409).json({
        success: false,
        error: `An account with email '${normalizedEmail}' already exists. Please log in instead.`,
      });
      return;
    }

    const saltRounds = 10;
    const password_hash = await bcrypt.hash(password, saltRounds);

    const newUser = classpulseStore.createUser({
      name: name.trim(),
      email: normalizedEmail,
      password_hash,
      role: 'student',
      roll_no,
      department,
    });

    const token = generateToken({
      id: newUser.id,
      name: newUser.name,
      email: newUser.email,
      role: newUser.role,
    });

    res.status(201).json({
      success: true,
      message: 'Student account registered successfully.',
      token,
      user: {
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
        department: newUser.department,
        roll_no: newUser.roll_no,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Registration failed.' });
  }
}

export async function login(req, res) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      res.status(400).json({ success: false, error: 'Email and password are required.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = classpulseStore.findUserByEmail(normalizedEmail);

    if (!user) {
      res.status(401).json({ success: false, error: 'Invalid email or password credentials.' });
      return;
    }

    const passwordMatches = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatches) {
      res.status(401).json({ success: false, error: 'Invalid email or password credentials.' });
      return;
    }

    const token = generateToken({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    });

    res.status(200).json({
      success: true,
      message: 'Authentication successful.',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
        roll_no: user.roll_no,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Login failed.' });
  }
}

export async function getMe(req, res) {
  if (!req.user) {
    res.status(401).json({ success: false, error: 'Unauthorized.' });
    return;
  }

  const user = classpulseStore.findUserById(req.user.id);
  if (!user) {
    res.status(404).json({ success: false, error: 'User record not found.' });
    return;
  }

  res.status(200).json({
    success: true,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      department: user.department,
      roll_no: user.roll_no,
      created_at: user.created_at,
    },
  });
}

export async function updateProfile(req, res) {
  if (!req.user) {
    res.status(401).json({ success: false, error: 'Unauthorized.' });
    return;
  }

  try {
    const updated = classpulseStore.updateUserProfile(req.user.id, req.body);
    res.status(200).json({
      success: true,
      message: 'Profile updated successfully.',
      user: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        role: updated.role,
        department: updated.department,
        roll_no: updated.roll_no,
      },
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
}

export async function demoLogin(req, res) {
  try {
    const { userType } = req.body;

    let targetEmail = 'rajesh.sharma@college.edu';
    if (userType === 'teacher2') targetEmail = 'ananya.iyer@college.edu';
    if (userType === 'student1' || userType === 'student') targetEmail = 'priya.patel@student.edu';
    if (userType === 'student2') targetEmail = 'rahul.verma@student.edu';

    const user = classpulseStore.findUserByEmail(targetEmail);
    if (!user) {
      res.status(404).json({ success: false, error: 'Demo user not found.' });
      return;
    }

    const token = generateToken({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    });

    res.status(200).json({
      success: true,
      message: `Authenticated as ${user.name} (${user.role}).`,
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
        roll_no: user.roll_no,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}
