const User = require('../models/User');
const OTP = require('../models/OTP');
const bcrypt = require('bcryptjs');
const { sendOTPEmail } = require('../utils/email');
const jwt = require('jsonwebtoken');


const generateToken = (id, role) => {
    return jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: '7d' });
};

exports.registerUser = async (req, res) => {
  const { name, email, password } = req.body;

  let userExists = await User.findOne({ email });
  if (userExists) {
    return res.status(400).json({ message: 'User already exists' });
  }

  const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
  try {
    const user = await User.create({ name, email, password: hashedPassword, role: 'user', isVerified: false });
    // res.status(201).json({ message: 'User registered successfully' });

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    await OTP.create({ email, otp, action: 'account_verification' });
    console.log(`Generated OTP for ${email}: ${otp}`); 
    await sendOTPEmail(email, otp, 'account_verification');

    res.status(201).json({ 
        message: 'User registered successfully. Please check your email for the OTP to verify your account.',
        email: user.email }); 


  }catch (error) {
    res.status(500).json({ message: 'Error registering user', error });
  }
};

exports.loginUser = async (req, res) => {
  const { email, password } = req.body; 
    try {
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    if(!user.isVerified && user.role === 'user') {
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        
        await OTP.deleteMany({ email, action: 'account_verification' }); // Delete any existing OTPs for this email
        await OTP.create({ email, otp, action: 'account_verification' });
        await sendOTPEmail(email, otp, 'account_verification');
        return res.status(400).json({ message: 'Account not verified. Please check your email for the OTP to verify your account.' });
    }

   res.json({
        message: 'Login successful',
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        token: generateToken(user._id, user.role) 
   });
  } catch (error) {
    res.status(500).json({ message: 'Error logging in', error });
  }
};

exports.verifyOtp = async (req, res) => {
  const { email, otp } = req.body; 
  const otpRecord = await OTP.findOne({ email, otp, action: 'account_verification' });

    if (!otpRecord) {
    return res.status(400).json({ message: 'Invalid or expired OTP' });
    }

    const user  = await User.findOneAndUpdate({ email }, { isVerified: true }, { new: true });
    await OTP.deleteMany({ email, action: 'account_verification' }); // Delete the OTP after successful verification
    res.json(
        {
            message: 'Account verified successfully. You can now log in.',
            _id: user._id,
            name: user.name,
            email: user.email,
            role: user.role,
            token: generateToken(user._id, user.role)
        }
    )
}    

