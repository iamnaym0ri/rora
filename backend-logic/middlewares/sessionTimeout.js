export default function sessionTimeout(req, res, next){
    if(req.session.user){
        const now = Date.now();
        const maxAge = 60 * 60 * 1000;

        console.log("Checking session:", req.session.user.username);

        if(req.session.lastActivity && now - req.session.lastActivity > maxAge){
            console.log("Expired");
            req.session.destroy(() => {
                return res.status(440).json({message: "Session has expired, please log back in."});
            })
        }else{
            if(req.method !== "GET"){
                req.session.lastActivity = now;
                console.log("last activity updated!");
            }else{
                console.log("Simple GET request");
            }

            next();
        }
    }else{
        console.log("Normal request");
        next();
    }
}