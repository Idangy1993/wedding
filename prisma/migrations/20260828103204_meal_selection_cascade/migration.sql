-- DropForeignKey
ALTER TABLE "meal_selections" DROP CONSTRAINT "meal_selections_meal_option_id_fkey";

-- AddForeignKey
ALTER TABLE "meal_selections" ADD CONSTRAINT "meal_selections_meal_option_id_fkey" FOREIGN KEY ("meal_option_id") REFERENCES "meal_options"("id") ON DELETE CASCADE ON UPDATE CASCADE;
