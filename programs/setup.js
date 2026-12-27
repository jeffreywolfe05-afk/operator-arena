// The passes (30-day pass, Pro, college) are sold by the server: prices are in server/worker.js, and selling opens in Cloudflare.
// These three are not sold by the server yet. Paste a payment link between the quotes and that button goes live.
window.SETUP = {
  pay: {
    plants: '',       // deposit or invoice for a plant project
    sponsors: '',     // $250 a month
    team: ''          // $49 a team
  }
};
