import "../App.css";
import { useNavigate } from "react-router-dom";

export default function CardContain({children, ...props}){
    const navigate = useNavigate()
    const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

    const resolveMediaUrl = (url) => {
        if (!url) return "";
        const u = String(url);
        if (/^https?:\/\//i.test(u) || u.startsWith("data:") || u.startsWith("blob:")) return u;
        if (!API_BASE_URL) return u;
        if (u.startsWith("/")) return `${API_BASE_URL}${u}`;
        return `${API_BASE_URL}/${u}`;
    };
    
    const {bgColor, width, height, shape, color, dataType, upData, transparent, content, radius, align, size, type, border, padding, margin, route, task, dimensions, background, shadow, classN} = props;
    const classNames = `card${type === "button" ? " button-style" : ""}${classN ? ` ${classN}` : ""}`;
    const imgSrc = upData ? resolveMediaUrl(content) : content;
    const style = {
        backgroundColor: transparent ? "transparent" : bgColor || undefined,
        backgroundImage: background ? `url(${background})`: undefined,
        backgroundSize: background ? "cover" : undefined,
        backgroundPosition: background ? "center" : undefined,
        backgroundRepeat : background ? "no-repeat" : undefined,
        padding: padding || undefined,
        margin: margin || undefined,
        width: dimensions || width || undefined,
        height: dimensions || height || undefined,
        color: color || "white",
        fontSize: size || undefined,
        textAlign: align || "center",
        borderRadius: shape == "circle" ? "50%" : (shape === "rectangular" && radius) ? radius : "0px",
        display: "flex",
        alignItems: "center",
        content: content || undefined,
        border: border || undefined,
        boxShadow: shadow,
        transition: "box-shadow 0.1s ease, transform 0.2s ease",
        justifyContent: align === "left" ? "flex-start" : align === "right" ? "flex-end" : "center"
    }

    if(type==="button" && task){
        return(
            <div className={classNames} style={style} onClick={()=> task()} role="button" onKeyDown={(e) => { if (e.key === "Enter" || e.key === " "){task()}}}>
                {children ? children : (dataType && dataType === "image" ? (
                    <img src={imgSrc} alt="Image" style={{width: "100%", height: "100%", objectFit: "cover"}}/>
                ) : (
                    <p>{content}</p>
                ))}
                
            </div>
        );
    }else if(type==="button"){
        return(
            <div className={classNames} style={style} onClick={() => navigate(route)} role="button" onKeyDown={(e) => { if (e.key === "Enter" || e.key === " "){ navigate(route)}}}>
                {children ? children : (dataType && dataType === "image" ? (
                    <img src={imgSrc} alt="Image" style={{width: "100%", height: "100%", objectFit: "cover"}}/>
                ) : (
                    <p>{content}</p>
                ))}
            </div>
        );
    }else{
        return(
          <div className={classNames} style={style}>
                {children ? children : (dataType && dataType === "image" ? (
                        <img src={imgSrc} alt="Image" style={{width: "100%", height: "100%", objectFit: "cover"}}/>
                ) : (
                    <p>{content}</p>
                ))}  
          </div>
        );
    }
}
