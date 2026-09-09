import { useId } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { infoFallback, infoOrigin, isInfoPath } from "./infoNavigation.js";

export default function InfoLink({ to, children, onClick, ...props }) {
  const location = useLocation();
  const navigate = useNavigate();
  const id = useId();
  const alreadyReading = isInfoPath(location.pathname);
  const origin = alreadyReading ? infoOrigin(location) : location;
  const navigationState = () => ({
    infoOrigin: origin,
    infoReturnIndex: alreadyReading ? location.state?.infoReturnIndex : window.history.state?.idx,
    infoScrollY: alreadyReading ? location.state?.infoScrollY : window.scrollY,
    infoFocusId: alreadyReading ? location.state?.infoFocusId : id,
    infoFallback: infoFallback(location),
  });
  return <Link {...props} to={to} replace={alreadyReading} data-info-link={id} state={navigationState()} onClick={event => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || (props.target && props.target !== "_self")) return;
    event.preventDefault();
    navigate(to, { replace: alreadyReading, state: navigationState() });
  }}>{children}</Link>;
}
