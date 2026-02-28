import { useState } from "react";
import { useAuth } from "../../useAuth.js";
import { useNavigate } from "react-router-dom";
import { useEffect } from "react";
import axios from "../../axios.jsx";
import toast from "react-hot-toast";

export default function Form({route, setError, ...props }){
    const [formData, setFormData] = useState({
        identifier: '',
        password: ''
    });
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');

    const { login, user } = useAuth(); 

    const navigate = useNavigate();

    useEffect(() => {
    if (user) {
        console.log("✅ User is now set, navigating to /app");
        navigate("/app", {replace: true});
    }
    }, [user, navigate]);

    const handleChange = (e) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value
        });
    }

    const handleLogin = async (e) => {
        e.preventDefault()

        try {
            const result = await login(formData.identifier, formData.password);
            const message = result.message;
            toast.success(message);
            console.log("User at time of navigation:", user);
        } catch (err) {
            const status = err.response?.status;
            const message = err.response?.data?.message || "Login failed";

            if (status === 404) {
                toast.error("User Does Not Exist. Please Create An Account😊.");
            } else if (status === 401) {
                toast.error("Incorrect password❌. Please Try Again.");
            } else {
                setError(message);
                console.error("Login Failed:", err);
            }
        }
    }

    const handleRegestration = async (e) => {
        e.preventDefault();

        if (password !== confirm) {
            setError("Carefull! Passwords Dont Match ❌")
            return;
        }

        try {
            const result = await axios.post(route, {
            username,
            password,
            name,
            email,
            });

            toast.success(result.data.message || "✅ Account created");

            const loginResult = await login(username, password, "register");

            if (loginResult.successful) {
                console.log("Navigating to rora");
                toast.success(`Welcome ${loginResult.user.username} ✨`);
                navigate("/app");
            } else {
                toast.error("Account created, but login failed. Please log in manually.");
            }
        } catch (error) {
            const status = error.response?.status
            const message = error.response?.data?.message || "Something Went Wrong 😞"
            if (status === 409) {
                toast.error("A user already exist with this email😭");
            } else {
                setError(message);
            }
        }
    };

    if(props.mode === "register"){
        return(
          <div>
            <form onSubmit={handleRegestration}>
                <div>
                    <label htmlFor="name">Full Name</label>
                    <input type="text" id="name" name="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Enter full name."required />
                </div>
                <div>
                    <label htmlFor="email">Email Address</label>
                    <input type="email" id="email" name="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email."required />
                </div>
                <div>
                    <label htmlFor="username">Username</label>
                    <input type="text" id="user" name="userName" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username."required />
                </div>
                <div>
                    <label htmlFor="password">Password</label>
                    <input type="password" id="pass" name="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password."required />
                </div>
                <div>
                    <label htmlFor="confirm">Confirm Password</label>
                    <input type="password" id="cPass" name="confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Confirm Password."required />
                </div>
                <button type="submit">✨Create Account✨</button>
            </form>
          </div>
        );
    }

    return(
       <div>
          <form onSubmit={handleLogin}>
            <div>
              <label htmlFor="identifier">Email or Username</label>
              <input type="text" id="identifier" value={formData.identifier} name="identifier" onChange={handleChange} required />
            </div>
            <div>
              <label htmlFor="password">Password</label>
              <input type="password" id="password" value={formData.password} name="password" onChange={handleChange} required />
            </div>
            <button type="submit">Login</button>
            </form>
       </div>
    );
}
