"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const db_1 = __importDefault(require("./db"));
function migrate() {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            console.log('Adding columns to logistics_vehicles...');
            yield db_1.default.query('ALTER TABLE logistics_vehicles ADD COLUMN IF NOT EXISTS trailer VARCHAR(100)');
            yield db_1.default.query('ALTER TABLE logistics_vehicles ADD COLUMN IF NOT EXISTS trailer_plate VARCHAR(50)');
            console.log('Migration successful');
            process.exit(0);
        }
        catch (e) {
            console.error(e);
            process.exit(1);
        }
    });
}
migrate();
