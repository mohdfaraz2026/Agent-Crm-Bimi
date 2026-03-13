import React from "react";

const Card = ({ children, className = "", noPadding = false, title, headerAction }) => {
  return (
    <div className={`card ${className}`}>
      {(title || headerAction) && (
        <div className="card-header flex items-center justify-between border-b px-6 py-4">
          {title && <h3 className="text-lg font-semibold text-gray-800">{title}</h3>}
          {headerAction && <div className="header-action">{headerAction}</div>}
        </div>
      )}
      <div className={noPadding ? "" : "card-body"}>{children}</div>
    </div>
  );
};

Card.Header = ({ children, className = "" }) => {
  return <div className={`card-header ${className}`}>{children}</div>;
};

Card.Body = ({ children, className = "" }) => {
  return <div className={`card-body ${className}`}>{children}</div>;
};

Card.Footer = ({ children, className = "" }) => {
  return <div className={`card-footer ${className}`}>{children}</div>;
};

export default Card;
