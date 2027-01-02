const pad = (value: number) => String(value).padStart(2, '0');


// Seconds as a clock shows them, with hours once there are any.
export default (seconds: number) => {
    let hours = Math.floor(seconds / 3600),
        minutes = Math.floor(seconds / 60) % 60;

    return `${hours ? `${hours}:${pad(minutes)}` : minutes}:${pad(seconds % 60)}`;
};
