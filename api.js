const API = {
    baseURL: 'https://your-backend-api.com/v1/game',
    userToken: localStorage.getItem('sapo_customer_token'),
    
    async saveScoreAndGetVoucher(score) {
        try {
            console.log("Đang gửi điểm mã hóa lên server...", score);
        } catch (error) {
            console.error("API Error", error);
        }
    },

    async applyVoucherToSapoCart(code) {
        console.log(`Đã add mã ${code} vào giỏ hàng checkout!`);
    },

    generateHash(score) {
        return btoa(score + "_SECURE_SALT");
    }
};