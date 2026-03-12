export default function sessionTimeout(req, res, next){
    if(req.session.user){
        const now = Date.now();
        const maxAge = 60 * 60 * 1000;

        if(req.session.lastActivity && now - req.session.lastActivity > maxAge){
            req.session.destroy(() => {
                return res.status(440).json({message: "Session has expired, please log back in."});
            })
        }else{
            if(req.method !== "GET"){
                req.session.lastActivity = now;
            }

            next();
        }
    }else{
        next();
    }
}
