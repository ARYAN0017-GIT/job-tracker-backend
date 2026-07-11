const errorHandler = (err, req, res, next) => {
  console.log("❌ Backend Error:", err.stack);

  res.status(err.status || 500).json({
    error: err.message || "Something went wrong on our server!",
  });
};

export default errorHandler;
