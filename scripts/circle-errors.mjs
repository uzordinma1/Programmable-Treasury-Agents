export function printCircleError(title, error) {
  const status = error.response?.status;
  const data = error.response?.data;
  const message = error.message || "Unknown Circle API error";

  console.error(title);
  if (status) {
    console.error(`Status: ${status}`);
  }
  if (data) {
    console.error(JSON.stringify(data, null, 2));
  } else {
    console.error(message);
    if (error.code) {
      console.error(`Code: ${error.code}`);
    }
    if (error.cause?.code) {
      console.error(`Cause: ${error.cause.code}`);
    }
  }
}
